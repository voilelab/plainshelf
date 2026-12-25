import { Encoding, Filesystem } from '@capacitor/filesystem';
import { currentCacheScopeKey } from '@/providers/cacheScope';
import {
  CACHE_DIRECTORY,
  deleteFileIgnoringMissing,
  isMissingError,
  LEGACY_BOOKS_DIR,
  scopeDir,
  SCOPES_DIR,
  UNSCOPED_DIR_NAME
} from '@/providers/mobileCacheFs';
import { getActiveShelfEntry } from '@/providers/mobileConfig';
import { mergeLocalReadingProgress, type ProgressEntry } from '@/storage/readingProgress';
import { parseProgressEntry } from '@/storage/readingProgress/document';

const SETTLED_KEY = 'plainshelf.progressFilesSettled';

interface ProgressFile {
  path: string;
  bookID: string;
  entry: ProgressEntry;
}

async function listDirectories(path: string): Promise<string[]> {
  try {
    const { files } = await Filesystem.readdir({ path, directory: CACHE_DIRECTORY });
    return files.filter((file) => file.type === 'directory').map((file) => file.name);
  } catch (err) {
    if (isMissingError(err)) return [];
    throw err;
  }
}

async function readProgressFile(path: string): Promise<ProgressEntry | null> {
  let data: unknown;
  try {
    ({ data } = await Filesystem.readFile({ path, directory: CACHE_DIRECTORY, encoding: Encoding.UTF8 }));
  } catch (err) {
    if (isMissingError(err)) return null;
    throw err;
  }
  try {
    const { char_offset, at } = JSON.parse(String(data)) as { char_offset?: unknown; at?: unknown };
    return parseProgressEntry({ offset: char_offset, at });
  } catch {
    return null;
  }
}

async function listProgressFiles(booksDir: string): Promise<ProgressFile[]> {
  const found: ProgressFile[] = [];
  for (const name of await listDirectories(booksDir)) {
    const path = `${booksDir}/${name}/progress.json`;
    const entry = await readProgressFile(path);
    if (entry) {
      found.push({ path, bookID: decodeURIComponent(name), entry });
    }
  }
  return found;
}

async function listShelfBooksDirs(): Promise<Array<{ shelfKey: string; booksDir: string }>> {
  const scopes = (await listDirectories(SCOPES_DIR)).filter((name) => name !== UNSCOPED_DIR_NAME);
  const dirs = scopes.map((name) => ({
    shelfKey: decodeURIComponent(name),
    booksDir: `${SCOPES_DIR}/${name}/books`
  }));
  const activeKey = currentCacheScopeKey();
  const adoptsLegacyBooks =
    getActiveShelfEntry()?.type === 'server' &&
    (await listDirectories(scopeDir(activeKey))).every((name) => name !== 'books');
  return adoptsLegacyBooks ? [...dirs, { shelfKey: activeKey, booksDir: LEGACY_BOOKS_DIR }] : dirs;
}

export async function settleProgressFiles(): Promise<void> {
  try {
    if (localStorage.getItem(SETTLED_KEY)) {
      return;
    }
    for (const { shelfKey, booksDir } of await listShelfBooksDirs()) {
      const files = await listProgressFiles(booksDir);
      if (files.length === 0) {
        continue;
      }
      await mergeLocalReadingProgress(
        shelfKey,
        Object.fromEntries(files.map(({ bookID, entry }) => [bookID, entry]))
      );
      for (const { path } of files) {
        await deleteFileIgnoringMissing(path);
      }
    }
    localStorage.setItem(SETTLED_KEY, '1');
  } catch (err) {
    console.error('Could not move the reading positions out of the downloads; the next start retries.', err);
  }
}
