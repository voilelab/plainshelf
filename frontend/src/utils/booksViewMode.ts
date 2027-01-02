import { getPreference, setPreference } from '@/storage/preferences';

export type BooksViewMode = 'list' | 'card' | 'title' | 'spine';

const BOOKS_VIEW_MODE_STORAGE_KEY = 'plainshelf.books.viewMode';

const BOOKS_VIEW_MODES: BooksViewMode[] = ['list', 'card', 'title', 'spine'];

export const DEFAULT_BOOKS_VIEW_MODE: BooksViewMode = 'card';

export function isBooksViewMode(value: string | null | undefined): value is BooksViewMode {
  return value !== null && value !== undefined && BOOKS_VIEW_MODES.includes(value as BooksViewMode);
}

function resolveStorageKey(key?: string): string {
  return key && key.trim().length > 0 ? key : BOOKS_VIEW_MODE_STORAGE_KEY;
}

export function getStoredBooksViewMode(storageKey?: string): BooksViewMode {
  const value = getPreference(resolveStorageKey(storageKey));
  return isBooksViewMode(value) ? value : DEFAULT_BOOKS_VIEW_MODE;
}

export function setStoredBooksViewMode(mode: BooksViewMode, storageKey?: string): void {
  setPreference(resolveStorageKey(storageKey), mode);
}