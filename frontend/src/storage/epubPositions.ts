import { getActiveShelfID, getApiBase } from '@/api/client';
import { buildDeviceDocumentKey } from '@/storage/deviceDocument';
import { getPreference, setPreference } from '@/storage/preferences';

export function epubSourceKey(kind: string, bookId: string, sourceId: string): string {
  const shelfKey = buildDeviceDocumentKey(getApiBase(), getActiveShelfID());
  return [kind, shelfKey, bookId, sourceId].map(encodeURIComponent).join(':');
}

const positionKey = (bookId: string, sourceId: string) => epubSourceKey('epub-position', bookId, sourceId);

export function getEpubPosition(bookId: string, sourceId: string): string | null {
  return getPreference(positionKey(bookId, sourceId));
}

export function saveEpubPosition(bookId: string, sourceId: string, cfi: string): void {
  setPreference(positionKey(bookId, sourceId), cfi);
}
