import {
  readDesktopReadingProgress,
  writeDesktopReadingProgress
} from '@/api/desktop';
import {
  createDesktopDocumentStorage,
  createInMemoryDocumentStorage,
  createLocalStorageDocumentStorage,
  type DeviceDocumentStorage
} from '@/storage/deviceDocument';

export type ReadingProgressStorage = DeviceDocumentStorage;

export const READING_PROGRESS_STORAGE_KEY = 'plainshelf.readingProgress';

export function createLocalStorageReadingProgressStorage(
  key: string = READING_PROGRESS_STORAGE_KEY
): ReadingProgressStorage {
  return createLocalStorageDocumentStorage(key);
}

export const MOBILE_READING_PROGRESS_PATH = 'plainshelf-cache/reading-progress.json';

export function startingFromLocalStorage(storage: ReadingProgressStorage): ReadingProgressStorage {
  const earlier = createLocalStorageReadingProgressStorage();
  return {
    load: async () => (await storage.load()) ?? earlier.load(),
    save: (text) => storage.save(text)
  };
}

export function createDesktopReadingProgressStorage(): ReadingProgressStorage {
  return createDesktopDocumentStorage({
    read: readDesktopReadingProgress,
    write: writeDesktopReadingProgress
  });
}

export function createInMemoryReadingProgressStorage(
  initial: string | null = null
): ReadingProgressStorage {
  return createInMemoryDocumentStorage(initial);
}
