import { Encoding, Filesystem } from '@capacitor/filesystem';
import { currentCacheScopeKey } from '@/providers/mobile/cacheScope';
import {
  CACHE_DIRECTORY,
  deleteFileIgnoringMissing,
  encode,
  isMissingError,
  LEGACY_BOOKS_DIR,
  scopeDir,
  SCOPES_DIR,
  UNSCOPED_DIR_NAME
} from '@/providers/mobile/mobileCacheFs';
import { getActiveShelfEntry } from '@/providers/mobile/mobileConfig';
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

async function moveProgressFiles(shelfKey: string, booksDir: string, names: string[]): Promise<unknown[]> {
  const failures: unknown[] = [];
  const found: ProgressFile[] = [];
  for (const name of names) {
    const path = `${booksDir}/${name}/progress.json`;
    try {
      const entry = await readProgressFile(path);
      if (entry) found.push({ path, bookID: decodeURIComponent(name), entry });
    } catch (err) {
      failures.push(err);
    }
  }
  if (found.length === 0) return failures;
  try {
    await mergeLocalReadingProgress(
      shelfKey,
      Object.fromEntries(found.map(({ bookID, entry }) => [bookID, entry]))
    );
    for (const { path } of found) {
      await deleteFileIgnoringMissing(path);
    }
  } catch (err) {
    failures.push(err);
  }
  return failures;
}

async function moveOrThrow(shelfKey: string, booksDir: string, names: string[]): Promise<void> {
  if (!shelfKey) return;
  const failures = await moveProgressFiles(shelfKey, booksDir, names);
  if (failures.length > 0) throw failures[0];
}

export function moveBookProgressFile(shelfKey: string, booksDir: string, bookID: string): Promise<void> {
  return moveOrThrow(shelfKey, booksDir, [encode(bookID)]);
}

export async function moveShelfProgressFiles(shelfKey: string): Promise<void> {
  const booksDir = `${scopeDir(shelfKey)}/books`;
  await moveOrThrow(shelfKey, booksDir, await listDirectories(booksDir));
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
    const failures: unknown[] = [];
    for (const { shelfKey, booksDir } of await listShelfBooksDirs()) {
      try {
        failures.push(...await moveProgressFiles(shelfKey, booksDir, await listDirectories(booksDir)));
      } catch (err) {
        failures.push(err);
      }
    }
    if (failures.length > 0) throw new AggregateError(failures);
    localStorage.setItem(SETTLED_KEY, '1');
  } catch (err) {
    console.error('Could not move all reading positions out of the downloads; the next start retries.', err);
  }
}
