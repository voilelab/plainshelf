import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ enabled: false, downloadBook: vi.fn(), removeDownload: vi.fn(), getDownloadState: vi.fn() }));
vi.mock('@/providers', () => ({ getBookshelfProvider: () => mocks }));
vi.mock('./useShelfCapabilities', () => ({ useShelfCapabilities: () => ({ download: { get value() { return mocks.enabled; } } }) }));
import { useOfflineDownload } from './useOfflineDownload';
import { ApiError } from '@/api/client';
beforeEach(() => { vi.clearAllMocks(); mocks.enabled = false; });
it('does not invoke offline methods when the shelf disables downloads', async () => {
  const download = useOfflineDownload(() => 'b1');
  expect(download.supported.value).toBe(false);
  await download.refresh();
  await download.download();
  await download.remove();
  expect(mocks.getDownloadState).not.toHaveBeenCalled();
  expect(mocks.downloadBook).not.toHaveBeenCalled();
  expect(mocks.removeDownload).not.toHaveBeenCalled();
});
it('uses the offline interface when the owning layer advertises downloads', async () => {
  mocks.enabled = true;
  const download = useOfflineDownload(() => 'b1');
  expect(download.supported.value).toBe(true);
  await download.download();
  expect(mocks.downloadBook).toHaveBeenCalledWith('b1');
  expect(download.state.value).toBe('downloaded');
});
it('shows a localized message when the shelf source is unreachable', async () => {
  mocks.enabled = true;
  mocks.downloadBook.mockRejectedValue(new ApiError('the shelf source is unavailable', { status: 503, code: 'SOURCE_UNAVAILABLE' }));
  const download = useOfflineDownload(() => 'b1');
  await download.download();
  expect(download.state.value).toBe('failed');
  expect(download.error.value).not.toContain('the shelf source is unavailable');
  expect(download.error.value).toBe('Cannot reach the shelf source. Check that the computer or NAS serving it is on.');
});
it('keeps the server message for an unmapped error code', async () => {
  mocks.enabled = true;
  mocks.downloadBook.mockRejectedValue(new ApiError('book not found', { status: 404, code: 'BOOK_NOT_FOUND' }));
  const download = useOfflineDownload(() => 'b1');
  await download.download();
  expect(download.error.value).toBe('book not found');
});
