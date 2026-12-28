// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  writeFile: vi.fn(),
  appendFile: vi.fn(),
  readdir: vi.fn(),
  rmdir: vi.fn()
}));

vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({ open: mocks.open }) }));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE', Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    writeFile: mocks.writeFile,
    appendFile: mocks.appendFile,
    readdir: mocks.readdir,
    rmdir: mocks.rmdir
  }
}));

import { openMobileFileExternally, removeStaleOpenedCopies } from './externalOpen';

const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.open.mockResolvedValue({});
  mocks.rmdir.mockResolvedValue(undefined);
});

describe('openMobileFileExternally', () => {
  it.each([
    ['Book.epub', 'application/epub+zip'],
    ['Scan.PDF', 'application/pdf']
  ])('hands a cache copy of %s over as %s and keeps it', async (name, mimeType) => {
    await expect(openMobileFileExternally({ blob: new Blob(['x']), name })).resolves.toEqual({ read_only_copy: true });

    const { path, directory } = mocks.writeFile.mock.calls[0][0];
    expect(directory).toBe('CACHE');
    expect(path).toMatch(new RegExp(`^opened/[^/]+/${name}$`));
    expect(mocks.open).toHaveBeenCalledWith({ path, mimeType });
    expect(mocks.rmdir).not.toHaveBeenCalled();
  });

  it('never writes over a copy that is already open', async () => {
    const file = { blob: new Blob(['x']), name: 'Book.epub' };
    await openMobileFileExternally(file);
    await openMobileFileExternally(file);

    const [first, second] = mocks.writeFile.mock.calls.map(([options]) => options.path);
    expect(first).not.toBe(second);
  });

  it('removes the copy when no app opens it', async () => {
    mocks.open.mockResolvedValue({ code: 'NO_APP' });

    await expect(openMobileFileExternally({ blob: new Blob(['x']), name: 'Book.epub' })).resolves.toMatchObject({
      code: 'NO_APP'
    });

    const copyDir = mocks.writeFile.mock.calls[0][0].path.replace('/Book.epub', '');
    expect(mocks.rmdir).toHaveBeenCalledWith({ path: copyDir, directory: 'CACHE', recursive: true });
  });

  it('removes a half-written copy without opening it', async () => {
    mocks.writeFile.mockRejectedValue(new Error('disk full'));

    await expect(openMobileFileExternally({ blob: new Blob(['x']), name: 'Book.pdf' })).rejects.toThrow('disk full');

    expect(mocks.open).not.toHaveBeenCalled();
    expect(mocks.rmdir).toHaveBeenCalledTimes(1);
  });

  it('refuses other formats', async () => {
    await expect(openMobileFileExternally({ blob: new Blob(['x']), name: 'Comic.cbz' })).rejects.toThrow('Comic.cbz');
    expect(mocks.writeFile).not.toHaveBeenCalled();
  });
});

describe('removeStaleOpenedCopies', () => {
  it('deletes only copies older than a week', async () => {
    const now = 100 * DAY_MS;
    mocks.readdir.mockResolvedValue({
      files: [
        { name: 'old', mtime: now - 8 * DAY_MS },
        { name: 'recent', mtime: now - 6 * DAY_MS },
        { name: 'just-opened', mtime: now }
      ]
    });

    await removeStaleOpenedCopies(now);

    expect(mocks.rmdir.mock.calls).toEqual([[{ path: 'opened/old', directory: 'CACHE', recursive: true }]]);
  });

  it('does nothing before the first copy exists', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mocks.readdir.mockRejectedValue(new Error('Directory does not exist'));

    await expect(removeStaleOpenedCopies()).resolves.toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });
});
