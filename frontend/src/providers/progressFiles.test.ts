// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

const { files, stored, unreadable } = vi.hoisted(() => ({
  files: new Map<string, string>(),
  stored: new Map<string, string>(),
  unreadable: new Set<string>()
}));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: stored.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void stored.set(key, value),
    remove: async ({ key }: { key: string }) => void stored.delete(key)
  }
}));
vi.mock('@capacitor/filesystem', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@capacitor/filesystem')>()),
  Filesystem: {
    async readdir({ path }: { path: string }) {
      const names = new Set([...files.keys()].filter((key) => key.startsWith(`${path}/`))
        .map((key) => key.slice(path.length + 1)).filter((rest) => rest.includes('/')).map((rest) => rest.split('/')[0]));
      if (names.size === 0) throw new Error('Folder does not exist.');
      return { files: [...names].map((name) => ({ name, type: 'directory' })) };
    },
    async readFile({ path }: { path: string }) {
      if (unreadable.has(path)) throw new Error('read failed');
      if (!files.has(path)) throw new Error('File does not exist.');
      return { data: files.get(path) };
    },
    async rmdir({ path }: { path: string }) {
      for (const key of [...files.keys()]) if (key.startsWith(`${path}/`)) files.delete(key);
    },
    async deleteFile({ path }: { path: string }) {
      if (!files.delete(path)) throw new Error('File does not exist.');
    }
  }
}));

import { cacheScopeKeyForEntry } from './cacheScope';
import { FilesystemMobileBookCache } from './filesystemMobileBookCache';
import { initMobileConfig, type ServerShelfEntry } from './mobileConfig';
import { moveShelfProgressFiles, settleProgressFiles } from './progressFiles';

const PROGRESS = 'plainshelf.readingProgress';
const active: ServerShelfEntry = { id: 'one', type: 'server', name: '', serverUrl: 'http://192.168.1.20:20000', shelfId: 'main' };
const activeKey = cacheScopeKeyForEntry(active);
const otherKey = cacheScopeKeyForEntry({ ...active, shelfId: 'comics' });

const progressPath = (key: string, book: string) =>
  `plainshelf-cache/scopes/${encodeURIComponent(key)}/books/${encodeURIComponent(book)}/progress.json`;
const putFile = (path: string, char_offset: number, at?: number) =>
  files.set(path, JSON.stringify({ char_offset, at }));
const positions = () => JSON.parse(localStorage.getItem(PROGRESS) ?? '{"shelves":{}}').shelves;

beforeEach(async () => {
  vi.restoreAllMocks();
  files.clear();
  unreadable.clear();
  stored.clear();
  localStorage.clear();
  stored.set('plainshelf.mobile.shelves', JSON.stringify([active]));
  stored.set('plainshelf.mobile.activeShelfId', active.id);
  await initMobileConfig();
});

describe('reading positions left in the downloads', () => {
  it('are stored per shelf, for shelves not in use too', async () => {
    putFile(progressPath(activeKey, 'a/b'), 40, 5);
    putFile(progressPath(otherKey, 'a/b'), 7);
    await settleProgressFiles();
    expect(positions()).toEqual({
      [activeKey]: { 'a/b': { offset: 40, at: 5 } },
      [otherKey]: { 'a/b': { offset: 7, at: 0 } }
    });
  });

  it('leave the downloads once stored', async () => {
    const path = progressPath(activeKey, 'a');
    putFile(path, 40, 5);
    await settleProgressFiles();
    expect(files.has(path)).toBe(false);
  });

  it('never replace a later position', async () => {
    const later = { [activeKey]: { a: { offset: 90, at: 9 } } };
    localStorage.setItem(PROGRESS, JSON.stringify({ version: 2, shelves: later }));
    putFile(progressPath(activeKey, 'a'), 40, 5);
    await settleProgressFiles();
    expect(positions()).toEqual(later);
  });

  it('are kept when storing them fails, and moved at the next start', async () => {
    const path = progressPath(activeKey, 'a');
    putFile(path, 40, 5);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    await settleProgressFiles();
    expect(logged).toHaveBeenCalled();
    expect(files.has(path)).toBe(true);
    failing.mockRestore();

    await settleProgressFiles();
    expect(positions()).toEqual({ [activeKey]: { a: { offset: 40, at: 5 } } });
  });

  it('do not stop the others when one file is corrupt', async () => {
    files.set(progressPath(activeKey, 'broken'), '{');
    putFile(progressPath(activeKey, 'a'), 40, 5);
    await settleProgressFiles();
    expect(positions()).toEqual({ [activeKey]: { a: { offset: 40, at: 5 } } });
  });

  it('do not stop the others when one file cannot be read, and move it once it can', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = progressPath(activeKey, 'a');
    unreadable.add(failing);
    putFile(failing, 7, 5);
    putFile(progressPath(activeKey, 'b'), 40, 5);
    putFile(progressPath(otherKey, 'c'), 9, 5);
    await settleProgressFiles();
    expect(positions()).toEqual({
      [activeKey]: { b: { offset: 40, at: 5 } },
      [otherKey]: { c: { offset: 9, at: 5 } }
    });

    unreadable.clear();
    await settleProgressFiles();
    expect(positions()[activeKey].a).toEqual({ offset: 7, at: 5 });
  });

  it('are moved before their download is removed', async () => {
    const path = progressPath(activeKey, 'a/b');
    putFile(path, 40, 5);
    await new FilesystemMobileBookCache().removeDownloadedBook('a/b');
    expect(positions()).toEqual({ [activeKey]: { 'a/b': { offset: 40, at: 5 } } });
    expect(files.has(path)).toBe(false);
  });

  it('keep their download when they cannot be moved', async () => {
    const path = progressPath(activeKey, 'a');
    putFile(path, 40, 5);
    unreadable.add(path);
    await expect(new FilesystemMobileBookCache().removeDownloadedBook('a')).rejects.toThrow('read failed');
    expect(files.has(path)).toBe(true);
  });

  it('of one shelf can be moved, or say that they could not be', async () => {
    putFile(progressPath(otherKey, 'a'), 40, 5);
    const failing = progressPath(otherKey, 'b');
    putFile(failing, 7, 5);
    unreadable.add(failing);
    await expect(moveShelfProgressFiles(otherKey)).rejects.toThrow('read failed');
    expect(positions()).toEqual({ [otherKey]: { a: { offset: 40, at: 5 } } });
  });

  it('from before downloads were kept per shelf go to the server shelf in use', async () => {
    putFile('plainshelf-cache/books/a/progress.json', 40, 5);
    await settleProgressFiles();
    expect(positions()).toEqual({ [activeKey]: { a: { offset: 40, at: 5 } } });
  });

  it('are looked for only until they were moved', async () => {
    await settleProgressFiles();
    putFile(progressPath(activeKey, 'a'), 40, 5);
    await settleProgressFiles();
    expect(positions()).toEqual({});
  });
});
