// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ native: false, writeFile: vi.fn(), appendFile: vi.fn(), deleteFile: vi.fn(async () => undefined), open: vi.fn(), content: vi.fn(), packed: vi.fn(), openFile: vi.fn(), shelfType: 'server' }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => mocks.native } }));
vi.mock('@capacitor/browser', () => ({ Browser: { open: mocks.open } }));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS' },
  Filesystem: { writeFile: mocks.writeFile, appendFile: mocks.appendFile, deleteFile: mocks.deleteFile }
}));
vi.mock('./externalOpen', () => ({ openMobileFileExternally: mocks.openFile }));
vi.mock('@/providers/mobileConfig', () => ({ getActiveShelfEntry: () => ({ type: mocks.shelfType }) }));
vi.mock('@/providers', () => ({ getBookshelfProvider: () => ({ downloadSource: mocks.content, downloadBookPackage: mocks.packed }) }));
vi.mock('@/providers/platformCapabilities', () => ({ createBrowserPlatform: () => ({}) }));
import { ApiError } from '@/api/client';
import { ServerUnreachableError } from '@/providers/serverUnreachableError';
import { createMobilePlatform } from './platform';
beforeEach(() => { vi.clearAllMocks(); mocks.native = false; mocks.shelfType = 'server'; });
it('keeps browser preview downloads on the browser path', () => {
  expect(createMobilePlatform().saveSourceToFile).toBeUndefined();
  expect(createMobilePlatform().openSourceExternally).toBeUndefined();
  expect(createMobilePlatform().coversMustBeFetchedAsBlob).toBe(true);
});
function writtenBytes(): string {
  return [...mocks.writeFile.mock.calls, ...mocks.appendFile.mock.calls]
    .map(([options]) => atob(options.data)).join('');
}
it('exports non-UTF-8 bytes unchanged to shared Documents', async () => {
  mocks.native = true;
  const bytes = [0x25, 0x50, 0x44, 0x46, 0xff, 0xfe, 0x00, 0x80];
  mocks.content.mockResolvedValue({ blob: new Blob([new Uint8Array(bytes)]), name: 'My Book.pdf' });
  await expect(createMobilePlatform().saveSourceToFile!('b1', 's1')).resolves.toBe('Documents/PlainShelf/My Book.pdf');
  expect(mocks.content).toHaveBeenCalledWith('b1', 's1');
  expect(mocks.writeFile).toHaveBeenCalledWith(expect.objectContaining({
    path: 'PlainShelf/My Book.pdf', directory: 'DOCUMENTS', recursive: true
  }));
  expect(mocks.writeFile.mock.calls[0][0]).not.toHaveProperty('encoding');
  expect(writtenBytes()).toBe(String.fromCharCode(...bytes));
});
it('exports the whole book to shared Documents', async () => {
  mocks.native = true;
  mocks.packed.mockResolvedValue({ blob: new Blob(['zip']), name: 'Dune.bookpkg.zip' });
  await expect(createMobilePlatform().saveBookPackageToFile!('b1')).resolves.toBe('Documents/PlainShelf/Dune.bookpkg.zip');
  expect(mocks.packed).toHaveBeenCalledWith('b1');
  expect(writtenBytes()).toBe('zip');
});
it('exports a large file in chunks that join back together', async () => {
  mocks.native = true;
  const bytes = Uint8Array.from({ length: 768 * 1024 + 5 }, (_, i) => i % 127);
  mocks.content.mockResolvedValue({ blob: new Blob([bytes]), name: 'Big.cbz' });
  await createMobilePlatform().saveSourceToFile!('b1', 's1');
  expect(mocks.appendFile).toHaveBeenCalledTimes(1);
  expect(writtenBytes() === new TextDecoder('latin1').decode(bytes)).toBe(true);
});
it('removes a half-written export', async () => {
  mocks.native = true;
  mocks.content.mockResolvedValue({ blob: new Blob(['x']), name: 'Full.txt' });
  mocks.writeFile.mockRejectedValueOnce(new Error('disk full'));
  await expect(createMobilePlatform().saveSourceToFile!('b1', 's1')).rejects.toThrow('disk full');
  expect(mocks.deleteFile).toHaveBeenCalledWith({ path: 'PlainShelf/Full.txt', directory: 'DOCUMENTS' });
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
