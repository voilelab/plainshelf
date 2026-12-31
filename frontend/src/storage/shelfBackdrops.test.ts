/**
 * @vitest-environment node
 */
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createShelfBackdropStorage } from './shelfBackdrops';

const SIDEBAR = { placement: 'sidebar', strength: 90 } as const;

function putRaw(shelfID: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('plainshelf-shelf-backdrops', 1);
    request.onsuccess = () => {
      const tx = request.result.transaction('backdrops', 'readwrite');
      tx.objectStore('backdrops').put(value, shelfID);
      tx.oncomplete = () => {
        request.result.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

describe('shelf backdrop storage', () => {
  it('keeps a color and an image per shelf id across reopening', async () => {
    const image = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    const first = createShelfBackdropStorage();
    await first.set('keep-a', { kind: 'color', swatch: 'sky', ...SIDEBAR });
    await first.set('keep-b', { kind: 'image', image, ...SIDEBAR });

    const reopened = createShelfBackdropStorage();
    expect(await reopened.get('keep-a')).toEqual({ kind: 'color', swatch: 'sky', ...SIDEBAR });
    const stored = await reopened.get('keep-b');
    expect(stored?.kind).toBe('image');
    if (stored?.kind !== 'image') return;
    expect(stored.image.type).toBe('image/png');
    expect([...new Uint8Array(await stored.image.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(await reopened.get('keep-c')).toBeNull();
  });

  it('removes only the cleared shelf', async () => {
    const storage = createShelfBackdropStorage();
    await storage.set('clear-a', { kind: 'color', swatch: 'rose', ...SIDEBAR });
    await storage.set('clear-b', { kind: 'color', swatch: 'sand', ...SIDEBAR });

    await storage.delete('clear-a');

    expect(await storage.get('clear-a')).toBeNull();
    expect(await storage.get('clear-b')).toEqual({ kind: 'color', swatch: 'sand', ...SIDEBAR });
  });

  it('reads an unknown swatch or a non-blob image as no backdrop', async () => {
    const storage = createShelfBackdropStorage();
    await storage.get('warm-up');
    await putRaw('bad-color', { kind: 'color', swatch: '#ff0000' });
    await putRaw('bad-image', { kind: 'image', image: 'data:image/png;base64,' });

    expect(await storage.get('bad-color')).toBeNull();
    expect(await storage.get('bad-image')).toBeNull();
  });

  it('keeps where the backdrop shows and how strong it is', async () => {
    const storage = createShelfBackdropStorage();
    const backdrop = { kind: 'color', swatch: 'sky', placement: 'both', strength: 35 } as const;

    await storage.set('display', backdrop);

    expect(await storage.get('display')).toEqual(backdrop);
  });

  it('keeps the built-in scene and reads an unknown one as no backdrop', async () => {
    const storage = createShelfBackdropStorage();
    await storage.set('scene', { kind: 'scene', scene: 'twilight-study', ...SIDEBAR });
    await putRaw('bad-scene', { kind: 'scene', scene: 'moon-base' });

    expect(await storage.get('scene')).toEqual({ kind: 'scene', scene: 'twilight-study', ...SIDEBAR });
    expect(await storage.get('bad-scene')).toBeNull();
  });

  it('reads a record from before placements as sidebar only', async () => {
    const storage = createShelfBackdropStorage();
    await storage.get('warm-up');
    await putRaw('old', { kind: 'color', swatch: 'sky' });

    expect(await storage.get('old')).toEqual({ kind: 'color', swatch: 'sky', ...SIDEBAR });
  });

  it('replaces an unknown placement or strength with the default', async () => {
    const storage = createShelfBackdropStorage();
    await storage.get('warm-up');
    await putRaw('bad-display', { kind: 'color', swatch: 'sky', placement: 'reader', strength: 400 });

    expect(await storage.get('bad-display')).toEqual({ kind: 'color', swatch: 'sky', ...SIDEBAR });
  });
});
