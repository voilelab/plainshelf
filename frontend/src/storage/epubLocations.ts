import { epubSourceKey } from '@/storage/epubPositions';
import { createIndexedDBStore, type IndexedDBStore } from '@/storage/indexedDBStore';

const FORMAT = 1;

export interface EpubPlace {
  section: number;
  textBefore: number;
}

export interface StoredEpubLocations {
  starts: (EpubPlace & { cfi: string })[];
  end: string;
  tocOffsets: (number | null)[];
}

let store: IndexedDBStore | null = null;

function openStore(): IndexedDBStore {
  store ??= createIndexedDBStore(indexedDB, 'plainshelf-epub-locations', 'locations');
  return store;
}

export function epubFingerprint(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  const words = new Uint32Array(data, 0, bytes.length >> 2);
  let hash = 0x811c9dc5;
  for (let i = 0; i < words.length; i += 1) hash = Math.imul(hash ^ words[i], 0x01000193);
  for (let i = words.length * 4; i < bytes.length; i += 1) hash = Math.imul(hash ^ bytes[i], 0x01000193);
  return `${FORMAT}:${bytes.length}:${hash >>> 0}`;
}

export async function getEpubLocations(
  bookId: string,
  sourceId: string,
  fingerprint: string
): Promise<StoredEpubLocations | null> {
  const record = await openStore().get(epubSourceKey('epub-locations', bookId, sourceId));
  const { fingerprint: stored, locations } = (record ?? {}) as Record<string, unknown>;
  return stored === fingerprint ? (locations as StoredEpubLocations) : null;
}

export async function saveEpubLocations(
  bookId: string,
  sourceId: string,
  fingerprint: string,
  locations: StoredEpubLocations
): Promise<void> {
  await openStore().set(epubSourceKey('epub-locations', bookId, sourceId), { fingerprint, locations });
}
