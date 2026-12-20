import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchJsonMock } = vi.hoisted(() => ({ fetchJsonMock: vi.fn() }));

vi.mock('./client', async () => {
  const actual = await vi.importActual<typeof import('./client')>('./client');
  return {
    ApiError: actual.ApiError,
    fetchJson: fetchJsonMock,
    buildShelfApiPath: (path: string) => `/api/shelves/s1${path}`,
    isMockApiMode: () => false
  };
});

const { getSkippedDirs } = await import('./skippedDirs');

beforeEach(() => {
  fetchJsonMock.mockReset();
});

describe('getSkippedDirs', () => {
  it('reads each skipped directory with its rule, reason and book count', async () => {
    fetchJsonMock.mockResolvedValueOnce({
      available: true,
      scanned_at: 1700000000,
      skipped_dirs: [
        { folder: ['Fiction', '@eaDir'], rule: 'default', reason: 'Synology', books: 2 },
        { folder: ['.git'], rule: 'hidden', reason: 'hidden', books: null }
      ]
    });

    await expect(getSkippedDirs()).resolves.toEqual({
      available: true,
      scannedAt: 1700000000,
      dirs: [
        { folder: ['Fiction', '@eaDir'], rule: 'default', reason: 'Synology', books: 2 },
        { folder: ['.git'], rule: 'hidden', reason: 'hidden', books: null }
      ]
    });
    expect(fetchJsonMock.mock.calls[0][0]).toBe('/api/shelves/s1/skipped-dirs');
  });

  it('reads a shelf without a walked scan as unavailable', async () => {
    fetchJsonMock.mockResolvedValueOnce({ available: false, skipped_dirs: [] });

    await expect(getSkippedDirs()).resolves.toEqual({ available: false, scannedAt: 0, dirs: [] });
  });
});
