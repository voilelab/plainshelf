import { getActiveShelfID, getApiBase } from '@/api/client';
import { buildDeviceDocumentKey } from '@/storage/deviceDocument';
import { getPreference, setPreference } from '@/storage/preferences';

function positionKey(bookId: string, sourceId: string): string {
  const shelfKey = buildDeviceDocumentKey(getApiBase(), getActiveShelfID());
  return ['epub-position', shelfKey, bookId, sourceId].map(encodeURIComponent).join(':');
}

export function getEpubPosition(bookId: string, sourceId: string): string | null {
  return getPreference(positionKey(bookId, sourceId));
}

export function saveEpubPosition(bookId: string, sourceId: string, cfi: string): void {
  setPreference(positionKey(bookId, sourceId), cfi);
}
