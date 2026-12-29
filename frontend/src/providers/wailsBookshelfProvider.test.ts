import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindWails, unbindWails } from '#testing/wailsRuntime';

const { openDesktopReaderMock } = vi.hoisted(() => ({
  openDesktopReaderMock: vi.fn()
}));

vi.mock('@/api/desktop', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/desktop')>();
  return {
    ...actual,
    openDesktopReader: openDesktopReaderMock
  };
});

vi.mock('@wailsio/runtime', () => import('#testing/wailsRuntime'));

import { setActiveShelfID } from '@/api/client';
import { BookNotDownloadedError } from './serverUnreachableError';
import { WailsBookshelfProvider, createWailsPlatform } from './wailsBookshelfProvider';

describe('WailsBookshelfProvider downloads', () => {
  const fetchMock = vi.fn();
  let downloaded: boolean;

  beforeEach(() => {
    downloaded = false;
    fetchMock.mockReset().mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') downloaded = true;
      if (init?.method === 'DELETE') {
        downloaded = false;
        return new Response(null, { status: 204 });
      }
      return Response.json({
        meta: { id: 'b 1', title: 'Emma' },
        download_state: downloaded ? 'downloaded' : 'not_downloaded'
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { location: { search: '' } });
    setActiveShelfID('lounge');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setActiveShelfID('');
  });

  it('follows a book through download and removal', async () => {
    const provider = new WailsBookshelfProvider();
    await expect(provider.getDownloadState('b 1')).resolves.toBe('not_downloaded');

    await provider.downloadBook('b 1');
    await expect(provider.getDownloadState('b 1')).resolves.toBe('downloaded');

    await provider.removeDownload('b 1');
    await expect(provider.getDownloadState('b 1')).resolves.toBe('not_downloaded');

    const writes = fetchMock.mock.calls.filter(([, init]) => ['PUT', 'DELETE'].includes(init?.method));
    expect(writes.map(([url]) => String(url))).toEqual(
      Array(2).fill(expect.stringContaining('/api/shelves/lounge/books/b%201/download'))
    );
  });

  it('reads a book without a state, as on a local shelf, as not downloaded', async () => {
    fetchMock.mockResolvedValue(Response.json({ meta: { id: 'b 1', title: 'Emma' } }));
    await expect(new WailsBookshelfProvider().getDownloadState('b 1')).resolves.toBe('not_downloaded');
  });
});

it.each([
  ['SaveSourceDownload', () => createWailsPlatform().saveSourceToFile!('book-1', 'src')],
  ['SaveBookPackage', () => createWailsPlatform().saveBookPackageToFile!('book-1')]
])('%s names a book that is not downloaded, and passes other errors on', async (method, save) => {
  try {
    const binding = vi.fn().mockRejectedValueOnce(new Error('BOOK_NOT_DOWNLOADED'));
    bindWails({ DesktopApp: { [method]: binding } });
    vi.stubGlobal('window', { __PLAINSHELF_DESKTOP__: true });
    await expect(save()).rejects.toBeInstanceOf(BookNotDownloadedError);

    const diskFull = new Error('disk full');
    binding.mockRejectedValueOnce(diskFull);
    await expect(save()).rejects.toBe(diskFull);
  } finally {
    vi.unstubAllGlobals();
    unbindWails();
  }
});

describe('WailsPlatform.openReader', () => {
  beforeEach(() => {
    openDesktopReaderMock.mockReset();
  });

  it('passes the book and section to the launch', async () => {
    openDesktopReaderMock.mockResolvedValue(undefined);

    await createWailsPlatform().openReader!('book-1', 3);

    expect(openDesktopReaderMock).toHaveBeenCalledWith('book-1', 3);
  });

  it('rethrows the launch error unchanged', async () => {
    const launchError = new Error('PlainShelfReader is neither next to the desktop app nor on PATH');
    openDesktopReaderMock.mockRejectedValue(launchError);

    await expect(createWailsPlatform().openReader!('book-1')).rejects.toBe(launchError);
  });
});

it('hands the outcome of opening a file in the default program back', async () => {
  try {
    const OpenSourceExternally = vi.fn().mockResolvedValue({ code: 'NO_APP' });
    bindWails({ DesktopApp: { OpenSourceExternally } });
    vi.stubGlobal('window', { __PLAINSHELF_DESKTOP__: true });

    await expect(createWailsPlatform().openSourceExternally!('book-1', 'src')).resolves.toEqual({ code: 'NO_APP' });
    expect(OpenSourceExternally).toHaveBeenCalledWith(expect.anything(), 'book-1', 'src');
  } finally {
    vi.unstubAllGlobals();
    unbindWails();
  }
});

it('exposes virtual-shelf management only when the native bindings exist', async () => {
  try {
    vi.stubGlobal('window', { location: { search: '?desktop-shell-preview=1' } });
    const preview = createWailsPlatform();
    expect(preview.shelves?.listShelfDetails).toBeUndefined();
    expect(preview.shelves?.retryShelf).toBeUndefined();

    const ListShelfDetails = vi.fn().mockResolvedValue([]);
    const RetryShelf = vi.fn().mockResolvedValue(undefined);
    bindWails({ DesktopApp: { ListShelfDetails, RetryShelf } });
    vi.stubGlobal('window', { __PLAINSHELF_DESKTOP__: true });
    const native = createWailsPlatform();
    await expect(native.shelves?.listShelfDetails?.()).resolves.toEqual([]);
    await native.shelves?.retryShelf?.('remote');
    expect(ListShelfDetails).toHaveBeenCalledOnce();
    expect(RetryShelf).toHaveBeenCalledWith('remote');
  } finally {
    vi.unstubAllGlobals();
    unbindWails();
  }
});
