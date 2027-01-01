import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BookshelfReader } from './bookshelfProvider';

const { getLocalReadingProgress, saveLocalReadingProgress } = vi.hoisted(() => ({
  getLocalReadingProgress: vi.fn(),
  saveLocalReadingProgress: vi.fn()
}));

const folderApi = vi.hoisted(() => ({
  createFolder: vi.fn(),
  renameFolder: vi.fn(),
  moveFolder: vi.fn(),
  deleteFolder: vi.fn(),
  setFolderIcon: vi.fn(),
  setFolderSortKey: vi.fn()
}));

vi.mock('@/api/folders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/folders')>()),
  ...folderApi
}));

vi.mock('@/storage/readingProgress', () => ({
  getLocalReadingProgress,
  saveLocalReadingProgress
}));

const { ServerBookshelfProvider } = await import('./serverBookshelfProvider');

describe('ServerBookshelfProvider reading progress', () => {
  beforeEach(() => {
    getLocalReadingProgress.mockReset();
    saveLocalReadingProgress.mockReset();
  });

  it('reads and writes device-local progress without using the book API', async () => {
    getLocalReadingProgress.mockResolvedValue({ char_offset: 42 });
    saveLocalReadingProgress.mockResolvedValue(undefined);
    const provider = new ServerBookshelfProvider();

    await expect(provider.getReadProgress('book-1')).resolves.toEqual({ char_offset: 42 });
    await provider.saveReadProgress('book-1', { char_offset: 99 });

    expect(getLocalReadingProgress).toHaveBeenCalledWith('book-1');
    expect(saveLocalReadingProgress).toHaveBeenCalledWith('book-1', { char_offset: 99 });
  });
});

describe('ServerBookshelfProvider shelf fallback', () => {
  it('does not offer a persisted shelf to fall back to', () => {
    const provider: BookshelfReader = new ServerBookshelfProvider();

    expect(provider.getPersistedShelfID).toBeUndefined();
  });
});

describe('ServerBookshelfProvider folder writes', () => {
  const provider = new ServerBookshelfProvider();

  it.each([
    ['createFolder', () => provider.createFolder('a/b'), ['a/b']],
    ['renameFolder', () => provider.renameFolder('a', 'b', { confirm: true }), ['a', 'b', { confirm: true }]],
    ['moveFolder', () => provider.moveFolder('a', '/', { confirm: true }), ['a', '/', { confirm: true }]],
    ['deleteFolder', () => provider.deleteFolder('a'), ['a']],
    ['setFolderIcon', () => provider.setFolderIcon('a', 'star', 'v1'), ['a', 'star', 'v1']],
    ['setFolderSortKey', () => provider.setFolderSortKey('a', 1024, 'v1', 'main'), ['a', 1024, 'v1', 'main']]
  ] as const)('%s passes its arguments on and surfaces the API error', async (name, write, args) => {
    const failure = new Error('refused');
    folderApi[name].mockReset().mockResolvedValueOnce(undefined).mockRejectedValueOnce(failure);

    await write();
    expect(folderApi[name]).toHaveBeenCalledExactlyOnceWith(...args);
    await expect(write()).rejects.toBe(failure);
  });
});
