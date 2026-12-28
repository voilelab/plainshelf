import { getActiveShelfID, getApiBase, isMockApiMode } from '@/api/client';
import { hasDesktopReadingProgressBinding } from '@/api/desktop';
import { getShell } from '@/providers/shell';
import type { BookmarkPayload, ReadingProgress } from '@/types/book';
import { buildDeviceDocumentKey, DeviceDocumentStore } from '@/storage/deviceDocument';
import {
  createReadingProgressDocument,
  getBookReadingEntry,
  getShelfReadingEntries,
  parseReadingProgressDocument,
  serializeReadingProgressDocument,
  withBookReadingOffset,
  withMergedReadingProgress,
  withMovedReadingProgress,
  type ProgressEntry,
  type ReadingProgressDocument
} from './document';
import {
  createDesktopReadingProgressStorage,
  createInMemoryReadingProgressStorage,
  createLocalStorageReadingProgressStorage,
  MOBILE_READING_PROGRESS_PATH,
  startingFromLocalStorage,
  type ReadingProgressStorage
} from './storage';

export type { ProgressEntry, ReadingProgressDocument } from './document';
export type { ReadingProgressStorage } from './storage';

export class ReadingProgressStore extends DeviceDocumentStore<ReadingProgressDocument> {
  constructor(storage: ReadingProgressStorage) {
    super(storage, parseReadingProgressDocument, serializeReadingProgressDocument);
  }

  async get(shelfKey: string, bookID: string): Promise<ReadingProgress> {
    const entry = await this.getEntry(shelfKey, bookID);
    return entry ? { char_offset: entry.offset } : { char_offset: 0, unread: true };
  }

  async getEntry(shelfKey: string, bookID: string): Promise<ProgressEntry | null> {
    return getBookReadingEntry(await this.read(), shelfKey, bookID);
  }

  async getEntries(shelfKey: string): Promise<Record<string, ProgressEntry>> {
    return getShelfReadingEntries(await this.read(), shelfKey);
  }

  async save(shelfKey: string, bookID: string, progress: BookmarkPayload): Promise<void> {
    await this.mutate((doc) =>
      withBookReadingOffset(doc, shelfKey, bookID, progress.char_offset, progress.at)
    );
  }

  async move(fromKey: string, toKey: string): Promise<void> {
    await this.mutate((doc) => withMovedReadingProgress(doc, fromKey, toKey));
  }

  async merge(shelfKey: string, entries: Record<string, ProgressEntry>): Promise<void> {
    await this.mutate((doc) => withMergedReadingProgress(doc, shelfKey, entries));
  }
}

function createMockReadingProgressStorage(): ReadingProgressStorage {
  const backing = createInMemoryReadingProgressStorage();
  let seeded = false;
  return {
    async load(): Promise<string | null> {
      if (!seeded) {
        seeded = true;
        const shelfKey = buildDeviceDocumentKey(getApiBase(), getActiveShelfID());
        let doc = createReadingProgressDocument();
        doc = withBookReadingOffset(doc, shelfKey, 'book-1', 17);
        doc = withBookReadingOffset(doc, shelfKey, 'book-2', 50);
        doc = withBookReadingOffset(doc, shelfKey, 'book-3', 40);
        await backing.save(serializeReadingProgressDocument(doc));
      }
      return backing.load();
    },
    save: (text: string) => backing.save(text)
  };
}

function createReadingProgressStorage(): ReadingProgressStorage {
  if (isMockApiMode()) {
    return createMockReadingProgressStorage();
  }

  if (hasDesktopReadingProgressBinding()) {
    return createDesktopReadingProgressStorage();
  }

  const fromShell = getShell()?.createDeviceDocumentStorage?.(MOBILE_READING_PROGRESS_PATH);
  return fromShell ? startingFromLocalStorage(fromShell) : createLocalStorageReadingProgressStorage();
}

let store: ReadingProgressStore | null = null;

function getReadingProgressStore(): ReadingProgressStore {
  if (!store) {
    store = new ReadingProgressStore(createReadingProgressStorage());
  }
  return store;
}

export const buildReadingProgressKey = buildDeviceDocumentKey;

function requireProgressKey(): string {
  const shelfID = getActiveShelfID().trim();
  if (!shelfID) {
    throw new Error('No shelf selected.');
  }
  return buildReadingProgressKey(getApiBase(), shelfID);
}

export function getLocalReadingProgress(bookID: string): Promise<ReadingProgress> {
  return getReadingProgressStore().get(requireProgressKey(), bookID);
}

export function getLocalReadingEntry(bookID: string): Promise<ProgressEntry | null> {
  return getReadingProgressStore().getEntry(requireProgressKey(), bookID);
}

export function getLocalReadingEntries(): Promise<Record<string, ProgressEntry>> {
  return getReadingProgressStore().getEntries(requireProgressKey());
}

export function saveLocalReadingProgress(
  bookID: string,
  progress: BookmarkPayload
): Promise<void> {
  return getReadingProgressStore().save(requireProgressKey(), bookID, progress);
}

export function moveLocalReadingProgress(fromKey: string, toKey: string): Promise<void> {
  return getReadingProgressStore().move(fromKey, toKey);
}

export function mergeLocalReadingProgress(
  shelfKey: string,
  entries: Record<string, ProgressEntry>
): Promise<void> {
  return getReadingProgressStore().merge(shelfKey, entries);
}
