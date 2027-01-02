import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { epubFingerprint, getEpubLocations, saveEpubLocations } from './epubLocations';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const locations = { starts: [{ section: 0, textBefore: 0, cfi: 'a' }], end: 'c', tocOffsets: [0, null] };

describe('EPUB locations kept on the device', () => {
  it('returns them only for the source and the file they were worked out from', async () => {
    const original = epubFingerprint(bytes(1, 2, 3, 4, 5));
    await saveEpubLocations('book', 'epub', original, locations);

    expect(await getEpubLocations('book', 'epub', original)).toEqual(locations);
    expect(await getEpubLocations('book', 'other', original)).toBeNull();
    expect(await getEpubLocations('book', 'epub', epubFingerprint(bytes(1, 2, 3, 4, 6)))).toBeNull();
    expect(await getEpubLocations('book', 'epub', epubFingerprint(bytes(1, 2, 9, 4, 5)))).toBeNull();
  });
});
