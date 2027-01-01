// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ native: false, writeFile: vi.fn(), appendFile: vi.fn(), deleteFile: vi.fn(), rename: vi.fn(), open: vi.fn(), content: vi.fn(), packed: vi.fn(), openFile: vi.fn(), freeSpace: vi.fn(), shelfType: 'server' }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => mocks.native } }));
vi.mock('@capacitor/browser', () => ({ Browser: { open: mocks.open } }));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS' },
  Filesystem: {
    writeFile: mocks.writeFile, appendFile: mocks.appendFile, deleteFile: mocks.deleteFile, rename: mocks.rename
  }
}));
vi.mock('@/providers/mobile/localShelf', () => ({ LocalShelf: { freeSpace: mocks.freeSpace } }));
vi.mock('./externalOpen', () => ({ openMobileFileExternally: mocks.openFile }));
vi.mock('@/providers/mobile/mobileConfig', () => ({ getActiveShelfEntry: () => ({ type: mocks.shelfType }) }));
vi.mock('@/providers', () => ({ getBookshelfProvider: () => ({ downloadSource: mocks.content, downloadBookPackage: mocks.packed }) }));
vi.mock('@/providers/platformCapabilities', () => ({ createBrowserPlatform: () => ({}) }));
import { ApiError } from '@/api/client';
import { ServerUnreachableError } from '@/providers/serverUnreachableError';
import { createMobilePlatform } from './platform';
const CHUNK = 768 * 1024;
const documents = new Map<string, string>();
function useFakeDocuments() {
  documents.clear();
  mocks.writeFile.mockReset().mockImplementation(async ({ path, data }) => { documents.set(path, atob(data)); });
  mocks.appendFile.mockReset().mockImplementation(async ({ path, data }) => {
    documents.set(path, documents.get(path)! + atob(data));
  });
  mocks.deleteFile.mockReset().mockImplementation(async ({ path }) => {
    if (!documents.delete(path)) throw new Error(`'deleteFile' failed because file at '${path}' does not exist.`);
  });
  mocks.rename.mockReset().mockImplementation(async ({ from, to }) => {
    const moved = documents.get(from);
    if (moved === undefined) throw new Error(`'rename' failed because file at '${from}' does not exist.`);
    documents.delete(to);
    documents.delete(from);
    documents.set(to, moved);
  });
}
function failRenameTo(target: string, damage: () => void) {
  const rename = mocks.rename.getMockImplementation()!;
  mocks.rename.mockImplementation(async (options) => {
    if (options.to !== target) return rename(options);
    mocks.rename.mockImplementation(rename);
    damage();
    throw new Error("'rename' failed with an unknown error.");
  });
}
function exportFile(name: string, content: string): Promise<string> {
  mocks.native = true;
  mocks.content.mockResolvedValue({ blob: new Blob([content]), name });
  return createMobilePlatform().saveSourceToFile!('b1', 's1') as Promise<string>;
}
beforeEach(() => {
  vi.clearAllMocks();
  useFakeDocuments();
  mocks.native = false;
  mocks.shelfType = 'server';
});
it('keeps browser preview downloads on the browser path', () => {
  expect(createMobilePlatform().saveSourceToFile).toBeUndefined();
  expect(createMobilePlatform().openSourceExternally).toBeUndefined();
  expect(createMobilePlatform().coversMustBeFetchedAsBlob).toBe(true);
});
it.each([true, false])('native %s needs a download to read and leaves out desktop-only settings', (native) => {
  mocks.native = native;
  const platform = createMobilePlatform();
  expect(platform.readingNeedsDownload).toBe(true);
  expect(platform.offersNewReader).toBeUndefined();
  expect(platform.editsIgnoredDirs).toBeUndefined();
  expect(platform.setsShelfBackdrop).toBeUndefined();
});
it.each([[true, true], [false, undefined]])('native %s sets MIME matching to %s', (native, expected) => {
  mocks.native = native;
  expect(createMobilePlatform().filePickerMatchesByMime).toBe(expected);
});
it('exports non-UTF-8 bytes unchanged to shared Documents', async () => {
  mocks.native = true;
  const bytes = [0x25, 0x50, 0x44, 0x46, 0xff, 0xfe, 0x00, 0x80];
  mocks.content.mockResolvedValue({ blob: new Blob([new Uint8Array(bytes)]), name: 'My Book.pdf' });
  await expect(createMobilePlatform().saveSourceToFile!('b1', 's1')).resolves.toBe('Documents/PlainShelf/My Book.pdf');
  expect(mocks.content).toHaveBeenCalledWith('b1', 's1');
  expect(mocks.writeFile).toHaveBeenCalledWith(expect.objectContaining({ directory: 'DOCUMENTS', recursive: true }));
  expect(mocks.writeFile.mock.calls[0][0]).not.toHaveProperty('encoding');
  expect(mocks.rename).toHaveBeenLastCalledWith(expect.objectContaining({
    directory: 'DOCUMENTS', to: 'PlainShelf/My Book.pdf', toDirectory: 'DOCUMENTS'
  }));
  expect([...documents]).toEqual([['PlainShelf/My Book.pdf', String.fromCharCode(...bytes)]]);
});
it('exports the whole book to shared Documents', async () => {
  mocks.native = true;
  mocks.packed.mockResolvedValue({ blob: new Blob(['zip']), name: 'Dune.bookpkg.zip' });
  await expect(createMobilePlatform().saveBookPackageToFile!('b1')).resolves.toBe('Documents/PlainShelf/Dune.bookpkg.zip');
  expect(mocks.packed).toHaveBeenCalledWith('b1');
  expect([...documents]).toEqual([['PlainShelf/Dune.bookpkg.zip', 'zip']]);
});
it('exports a large file in chunks that join back together', async () => {
  const content = 'abcdefg'.repeat(CHUNK / 4);
  await exportFile('Big.cbz', content);
  expect(mocks.appendFile).toHaveBeenCalledTimes(1);
  expect(documents.get('PlainShelf/Big.cbz') === content).toBe(true);
});
it('replaces an earlier export of the same name without leaving a second file', async () => {
  documents.set('PlainShelf/Book.txt', 'old');
  await exportFile('Book.txt', 'new');
  expect([...documents]).toEqual([['PlainShelf/Book.txt', 'new']]);
});
it.each([
  ['with no earlier export', []],
  ['next to an earlier export', [['PlainShelf/Book.txt', 'old']]]
] as [string, [string, string][]][])('leaves no partial file when writing fails %s', async (_name, before) => {
  const tooBig = 'x'.repeat(CHUNK + 1);
  const failWrite = async ({ path }: { path: string }) => {
    documents.set(path, 'half');
    throw new Error('disk full');
  };
  for (const step of [mocks.writeFile, mocks.appendFile]) {
    useFakeDocuments();
    before.forEach(([path, content]) => documents.set(path, content));
    step.mockImplementation(failWrite);
    await expect(exportFile('Book.txt', tooBig)).rejects.toThrow('disk full');
    expect(step).toHaveBeenCalledTimes(1);
    expect([...documents]).toEqual(before);
  }
});
it('puts the earlier export back when the new file cannot take its name', async () => {
  documents.set('PlainShelf/Book.txt', 'old');
  failRenameTo('PlainShelf/Book.txt', () => documents.set('PlainShelf/Book.txt', 'half'));
  await expect(exportFile('Book.txt', 'new')).rejects.toThrow('unknown error');
  expect([...documents]).toEqual([['PlainShelf/Book.txt', 'old']]);
});
it('leaves no partial file when a first export cannot take its name', async () => {
  failRenameTo('PlainShelf/Book.txt', () => documents.set('PlainShelf/Book.txt', 'half'));
  await expect(exportFile('Book.txt', 'new')).rejects.toThrow('unknown error');
  expect([...documents]).toEqual([]);
});
it('keeps the earlier export when it cannot be moved aside', async () => {
  documents.set('PlainShelf/Book.txt', 'old');
  mocks.rename.mockImplementation(async ({ to }) => {
    documents.set(to, 'half');
    throw new Error("'rename' failed with an unknown error.");
  });
  await expect(exportFile('Book.txt', 'new')).rejects.toThrow('unknown error');
  expect([...documents]).toEqual([['PlainShelf/Book.txt', 'old']]);
});
it('reads free storage from the device, and only there', async () => {
  expect(createMobilePlatform().getFreeStorageBytes).toBeUndefined();
  mocks.native = true;
  mocks.freeSpace.mockResolvedValue({ bytes: 4096 });
  await expect(createMobilePlatform().getFreeStorageBytes!()).resolves.toBe(4096);
});
it('opens authorization in the native browser', async () => {
  mocks.native = true;
  await createMobilePlatform().openExternalUrl!('https://example.com/auth');
  expect(mocks.open).toHaveBeenCalledWith({ url: 'https://example.com/auth' });
});
it.each(['server', 'local', 'pcloud', 'dav'])('hands the original of a %s shelf to another app', async (shelfType) => {
  mocks.native = true;
  mocks.shelfType = shelfType;
  const file = { blob: new Blob(['x']), name: 'Book.epub' };
  mocks.content.mockResolvedValue(file);
  mocks.openFile.mockResolvedValue({ read_only_copy: true });
  await expect(createMobilePlatform().openSourceExternally!('b1', 's1')).resolves.toEqual({ read_only_copy: true });
  expect(mocks.content).toHaveBeenCalledWith('b1', 's1');
  expect(mocks.openFile).toHaveBeenCalledWith(file);
});
it.each([
  ['a server', 'server', new ServerUnreachableError()],
  ['a pCloud', 'pcloud', new ApiError('offline', { status: 503, code: 'BOOK_NOT_DOWNLOADED' })],
  ['a WebDAV', 'dav', new ApiError('offline', { status: 503, code: 'SOURCE_UNAVAILABLE' })]
])('asks for a connection when %s original cannot be reached', async (_name, shelfType, error) => {
  mocks.native = true;
  mocks.shelfType = shelfType;
  mocks.content.mockRejectedValue(error);
  await expect(createMobilePlatform().openSourceExternally!('b1', 's1')).resolves.toEqual({ code: 'NEEDS_CONNECTION' });
});
it.each([
  ['a refused read', 'server', new ApiError('gone', { status: 404 })],
  ['a local shelf failure', 'local', new TypeError('broken')]
])('passes on %s instead of blaming the connection', async (_name, shelfType, error) => {
  mocks.native = true;
  mocks.shelfType = shelfType;
  mocks.content.mockRejectedValue(error);
  await expect(createMobilePlatform().openSourceExternally!('b1', 's1')).rejects.toBe(error);
});
it('does not blame the connection when the copy cannot be written', async () => {
  mocks.native = true;
  mocks.content.mockResolvedValue({ blob: new Blob(['x']), name: 'Book.pdf' });
  mocks.openFile.mockRejectedValue(new Error('disk full'));
  await expect(createMobilePlatform().openSourceExternally!('b1', 's1')).rejects.toThrow('disk full');
});
