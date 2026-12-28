// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { strToU8, zipSync } from 'fflate';

const { addReadHistoryMock, clearReadHistoryMock, getReadHistoryIDsMock } = vi.hoisted(() => ({
  addReadHistoryMock: vi.fn(),
  clearReadHistoryMock: vi.fn(),
  getReadHistoryIDsMock: vi.fn()
}));

vi.mock('@/storage/readHistory', () => ({
  addReadHistory: addReadHistoryMock,
  clearReadHistory: clearReadHistoryMock,
  getReadHistoryIDs: getReadHistoryIDsMock
}));

import { ApiError, InterruptedDownloadError, setActiveShelfID, setApiBase } from '@/api/client';
import type { Book, PaginatedBooks } from '@/types/book';
import type { SourceMeta } from '@/types/source';
import { getLocalReadingEntries } from '@/storage/readingProgress';
import type { BookshelfReader } from './bookshelfProvider';
import { InMemoryMobileBookCache } from './mobileBookCache';
import { setShowNsfwOnDevice } from '@/composables/useDeviceNsfwPreference';
import { InMemoryMobileCoverCache } from './mobileCoverCache';
import { DOWNLOAD_SHELF_CHANGED_ERROR, MobileBookshelfProvider } from './mobileBookshelfProvider';
import { ServerUnreachableError } from './serverUnreachableError';

const SERVER_A = 'http://10.0.2.2:20000';
const SERVER_B = 'http://192.168.1.50:20000';
const SHELF_A = 'default_shelf';
const SHELF_B = 'comics';

function connectTo(apiBase: string, shelfID: string): void {
  setApiBase(apiBase);
  setActiveShelfID(shelfID);
}


function makeBook(id: string, overrides: Partial<Book> = {}): Book {
  return {
    id,
    title: `Title of ${id}`,
    authors: ['Author A'],
    tags: [],
    folders: ['shelf-1'],
    ...overrides
  };
}

function makeSource(id: string): SourceMeta {
  return {
    id,
    created_at: '2026-07-01T00:00:00Z',
    comment: `comment for ${id}`,
    md5_hash: `md5-${id}`
  };
}

function unreachableError(): TypeError {
  return new TypeError('Failed to fetch');
}

function timeoutError(): ApiError {
  return new ApiError('Request timed out — the shelf may be slow or unavailable.', { isTimeout: true });
}

function statusError(status: number): ApiError {
  return new ApiError(`HTTP ${status}`, { status });
}

async function seedDownloadedBook(
  cache: InMemoryMobileBookCache,
  id: string,
  sourceId = 'src-1'
): Promise<void> {
  await cache.saveDownloadedBook({
    book: makeBook(id),
    sources: [makeSource(sourceId)],
    downloaded_at: '2026-07-10T12:00:00Z',
    local_version: 'v-local',
    remote_version: 'v-remote'
  });
}

describe('MobileBookshelfProvider — server-unreachable-while-online fallback', () => {
  let cache: InMemoryMobileBookCache;

  beforeEach(() => {
    cache = new InMemoryMobileBookCache();
  });

  function makeProvider(remote: Partial<BookshelfReader>, isOnline = () => true): MobileBookshelfProvider {
    return new MobileBookshelfProvider(remote as BookshelfReader, cache, isOnline);
  }

  describe('listBooks', () => {
    it('falls back to the cache when the remote is unreachable (transport error)', async () => {
      await seedDownloadedBook(cache, 'book-1');
      const listBooks = vi.fn().mockRejectedValue(unreachableError());
      const provider = makeProvider({ listBooks });

      const result = await provider.listBooks(1, 20);

      expect(result.items.map((book) => book.id)).toEqual(['book-1']);
      expect(listBooks).toHaveBeenCalledTimes(1);
    });

    it('marks only a listing served from the cache as downloaded-only', async () => {
      await seedDownloadedBook(cache, 'book-1');
      const full: PaginatedBooks = { items: [makeBook('book-1'), makeBook('book-2')], total: 2, page: 1, pageSize: 20 };
      const listBooks = vi.fn().mockRejectedValueOnce(unreachableError()).mockResolvedValue(full);

      const provider = makeProvider({ listBooks });
      expect((await provider.listBooks(1, 20)).downloaded_only).toBe(true);
      expect((await provider.listBooks(1, 20)).downloaded_only).toBeUndefined();
      expect((await makeProvider({ listBooks }, () => false).listBooks(1, 20)).downloaded_only).toBe(true);
    });

    it('keeps the series of a downloaded book in the fallback listing', async () => {
      await cache.saveDownloadedBook({
        book: makeBook('book-1', { series: { name: 'Saga', index: 2 } }),
        sources: [makeSource('src-1')],
        downloaded_at: '2026-07-10T12:00:00Z'
      });
      const provider = makeProvider({ listBooks: vi.fn().mockRejectedValue(unreachableError()) });

      const result = await provider.listBooks(1, 20);

      expect(result.items[0]?.series).toEqual({ name: 'Saga', index: 2 });
    });

    it('falls back to the cache when the remote request times out', async () => {
      await seedDownloadedBook(cache, 'book-1');
      const listBooks = vi.fn().mockRejectedValue(timeoutError());
      const provider = makeProvider({ listBooks });

      const result = await provider.listBooks(1, 20);

      expect(result.items.map((book) => book.id)).toEqual(['book-1']);
    });

    it('rethrows a real HTTP error status (e.g. 503) instead of falling back', async () => {
      await seedDownloadedBook(cache, 'book-1');
      const listBooks = vi.fn().mockRejectedValue(statusError(503));
      const provider = makeProvider({ listBooks });

      await expect(provider.listBooks(1, 20)).rejects.toMatchObject({ status: 503 });
    });

    it('falls back when a virtual shelf reports its source unreachable', async () => {
      await seedDownloadedBook(cache, 'book-1');
      const listBooks = vi
        .fn()
        .mockRejectedValue(new ApiError('the shelf source is unavailable', { status: 503, code: 'SOURCE_UNAVAILABLE' }));
      const provider = makeProvider({ listBooks });

      const result = await provider.listBooks(1, 20);

      expect(result.items.map((book) => book.id)).toEqual(['book-1']);
    });

    it('does not call remote at all when isOnline() is false', async () => {
      await seedDownloadedBook(cache, 'book-1');
      const listBooks = vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 } as PaginatedBooks);
      const provider = makeProvider({ listBooks }, () => false);

      const result = await provider.listBooks(1, 20);

      expect(result.items.map((book) => book.id)).toEqual(['book-1']);
      expect(listBooks).not.toHaveBeenCalled();
    });
  });

  describe('getBook', () => {
    it('falls back to the cached book when unreachable and cache has it', async () => {
      await seedDownloadedBook(cache, 'book-1');
      const getBook = vi.fn().mockRejectedValue(unreachableError());
      const provider = makeProvider({ getBook });

      const result = await provider.getBook('book-1');

      expect(result.id).toBe('book-1');
    });

    it('rethrows the original transport error when unreachable and cache misses', async () => {
      const originalError = unreachableError();
      const getBook = vi.fn().mockRejectedValue(originalError);
      const provider = makeProvider({ getBook });

      await expect(provider.getBook('missing-book')).rejects.toBe(originalError);
    });
  });

  describe('listSources / getSource', () => {
    it('listSources falls back to cached sources when unreachable', async () => {
      await seedDownloadedBook(cache, 'book-1', 'src-1');
      const listSources = vi.fn().mockRejectedValue(unreachableError());
      const provider = makeProvider({ listSources });

      const result = await provider.listSources('book-1');

      expect(result.map((source) => source.id)).toEqual(['src-1']);
    });

    it('getSource falls back to the cached source when unreachable', async () => {
      await seedDownloadedBook(cache, 'book-1', 'src-1');
      const getSource = vi.fn().mockRejectedValue(unreachableError());
      const provider = makeProvider({ getSource });

      const result = await provider.getSource('book-1', 'src-1');

      expect(result.id).toBe('src-1');
    });
  });

  describe('getReadProgress', () => {
    beforeEach(() => {
      connectTo(SERVER_A, SHELF_A);
      localStorage.clear();
    });

    it('starts at zero when the book was never read', async () => {
      expect(await makeProvider({}).getReadProgress('book-1')).toEqual({ char_offset: 0, unread: true });
    });

    it('survives removing the download and is listed for the dashboard', async () => {
      const provider = makeProvider({});
      await provider.saveReadProgress('book-1', { char_offset: 42, at: 5 });

      await provider.removeDownload('book-1');

      expect(await provider.getReadProgress('book-1')).toEqual({ char_offset: 42 });
      expect(await getLocalReadingEntries()).toEqual({ 'book-1': { offset: 42, at: 5 } });
    });

    it('keeps the same book id apart on two shelves', async () => {
      const provider = makeProvider({});
      await provider.saveReadProgress('book-1', { char_offset: 42 });

      connectTo(SERVER_A, SHELF_B);

      expect(await provider.getReadProgress('book-1')).toEqual({ char_offset: 0, unread: true });
    });
  });

});

describe('MobileBookshelfProvider — adult content in the offline cache', () => {
  let cache: InMemoryMobileBookCache;

  const MARKED = 'marked-book';
  const PLAIN = 'plain-book';

  beforeEach(async () => {
    cache = new InMemoryMobileBookCache();
    setShowNsfwOnDevice(false);

    for (const [id, mark] of [
      [PLAIN, {}],
      [MARKED, { nsfw: true }]
    ] as [string, Partial<Book>][]) {
      await cache.saveDownloadedBook({
        book: makeBook(id, mark),
        sources: [makeSource('src-1')],
        downloaded_at: '2026-07-10T12:00:00Z'
      });
      await cache.saveCachedBookContent(id, { content: `${id} text` });
      await cache.saveCachedSourceContent(id, 'src-1', `${id} source`);
      await cache.saveCachedCover(id, new Blob(['cover']));
      await cache.saveCachedAsset(id, 'src-1', 'fig.png', new Blob(['image']));
    }
  });

  afterEach(() => {
    setShowNsfwOnDevice(false);
  });

  function pcloudBacked(isOnline = () => false): MobileBookshelfProvider {
    const remote: Partial<BookshelfReader> = {
      filtersNsfwOnDevice: () => true,
      listBooks: () => Promise.reject(unreachableError()),
      getBook: () => Promise.reject(unreachableError()),
      getBookContent: () => Promise.reject(unreachableError()),
      getBookCover: () => Promise.reject(unreachableError()),
      listSources: () => Promise.reject(unreachableError()),
      getSource: () => Promise.reject(unreachableError()),
      getSourceContent: () => Promise.reject(unreachableError()),
      getSourceAsset: () => Promise.reject(unreachableError()),
      getSourceAssetsBundle: () => Promise.reject(unreachableError())
    };
    return new MobileBookshelfProvider(remote as BookshelfReader, cache, isOnline);
  }

  it('leaves a marked download out of the offline listing and its total', async () => {
    const page = await pcloudBacked().listBooks(1, 20);

    expect(page.items.map((book) => book.id)).toEqual([PLAIN]);
    expect(page.total).toBe(1);
  });

  it('leaves it out of the unreachable-server fallback too', async () => {
    const page = await pcloudBacked(() => true).listBooks(1, 20);

    expect(page.items.map((book) => book.id)).toEqual([PLAIN]);
  });

  it('answers a marked download by id as an offline cache miss', async () => {
    const provider = pcloudBacked();

    await expect(provider.getBook(MARKED)).rejects.toThrow();
    await expect(provider.getBook(PLAIN)).resolves.toMatchObject({ id: PLAIN });
  });

  it('withholds its content, cover, sources and illustrations', async () => {
    const provider = pcloudBacked();

    await expect(provider.getBookContent(MARKED)).rejects.toThrow();
    await expect(provider.downloadSource(MARKED, 'src-1')).rejects.toThrow();
    await expect(provider.getBookCover(MARKED)).rejects.toThrow();
    await expect(provider.getSourceContent(MARKED, 'src-1')).rejects.toThrow();
    await expect(provider.getSourceAsset(MARKED, 'src-1', 'fig.png')).rejects.toThrow();
    await expect(provider.listSources(MARKED)).resolves.toEqual([]);
    await expect(provider.getDownloadState(MARKED)).resolves.toBe('not_downloaded');
  });

  it('keeps serving the unmarked download from the same cache', async () => {
    const provider = pcloudBacked();

    await expect(provider.getBookContent(PLAIN)).resolves.toEqual({ content: `${PLAIN} text` });
    await expect(provider.getSourceAsset(PLAIN, 'src-1', 'fig.png')).resolves.toBeInstanceOf(Blob);
    await expect(provider.getDownloadState(PLAIN)).resolves.toBe('downloaded');
  });

  it('leaves the marked download out of the downloads list', async () => {
    const entries = await pcloudBacked().listDownloadedBookEntries();

    expect(entries.map((entry) => entry.book.id)).toEqual([PLAIN]);
  });

  it('serves it again once the device setting is on', async () => {
    setShowNsfwOnDevice(true);
    const provider = pcloudBacked();

    expect((await provider.listBooks(1, 20)).items.map((book) => book.id)).toEqual([PLAIN, MARKED]);
    await expect(provider.getBookContent(MARKED)).resolves.toEqual({ content: `${MARKED} text` });
    await expect(provider.getDownloadState(MARKED)).resolves.toBe('downloaded');
  });

  it('filters nothing when the backend has a server to answer for it', async () => {
    const remote: Partial<BookshelfReader> = {
      listBooks: () => Promise.reject(unreachableError()),
      getBookContent: () => Promise.reject(unreachableError())
    };
    const provider = new MobileBookshelfProvider(remote as BookshelfReader, cache, () => false);

    const page = await provider.listBooks(1, 20);
    expect(page.items.map((book) => book.id).sort()).toEqual([MARKED, PLAIN]);
    await expect(provider.getBookContent(MARKED)).resolves.toEqual({ content: `${MARKED} text` });
    await expect(provider.getDownloadState(MARKED)).resolves.toBe('downloaded');
  });
});

describe('MobileBookshelfProvider — downloads taken before the marks existed', () => {
  let cache: InMemoryMobileBookCache;
  let localNsfwMarks: ReturnType<typeof vi.fn>;

  const OLD_MARKED = 'old-marked';
  const OLD_PLAIN = 'old-plain';

  beforeEach(async () => {
    connectTo(SERVER_A, SHELF_A);
    cache = new InMemoryMobileBookCache();
    setShowNsfwOnDevice(false);
    for (const id of [OLD_MARKED, OLD_PLAIN]) {
      await cache.saveDownloadedBook({
        book: makeBook(id),
        sources: [makeSource('src-1')],
        downloaded_at: '2026-07-10T12:00:00Z',
        size_bytes: 1024
      });
      await cache.saveCachedBookContent(id, { content: `${id} text` });
      await cache.saveCachedCover(id, new Blob(['cover']));
    }

    localNsfwMarks = vi.fn(async () =>
      new Map([
        [OLD_MARKED, { nsfw: true }],
        [OLD_PLAIN, { nsfw: false }]
      ])
    );
  });

  afterEach(() => {
    setShowNsfwOnDevice(false);
    connectTo(SERVER_A, SHELF_A);
  });

  function pcloudBacked(remoteOverrides: Partial<BookshelfReader> = {}): MobileBookshelfProvider {
    const remote: Partial<BookshelfReader> = {
      filtersNsfwOnDevice: () => true,
      localNsfwMarks: localNsfwMarks as unknown as BookshelfReader['localNsfwMarks'],
      listBooks: () => Promise.reject(unreachableError()),
      getBook: () => Promise.reject(unreachableError()),
      getBookContent: () => Promise.reject(unreachableError()),
      getBookCover: () => Promise.reject(unreachableError()),
      listSources: () => Promise.reject(unreachableError()),
      getSource: () => Promise.reject(unreachableError()),
      getSourceContent: () => Promise.reject(unreachableError()),
      ...remoteOverrides
    };
    return new MobileBookshelfProvider(remote as BookshelfReader, cache, () => false);
  }

  it('hides one that the shelf marks, from the listing, the downloads page and its id', async () => {
    const provider = pcloudBacked();

    const page = await provider.listBooks(1, 20);
    expect(page.items.map((book) => book.id)).toEqual([OLD_PLAIN]);
    expect(page.total).toBe(1);

    const entries = await provider.listDownloadedBookEntries();
    expect(entries.map((entry) => entry.book.id)).toEqual([OLD_PLAIN]);

    await expect(provider.getBook(OLD_MARKED)).rejects.toThrow();
    await expect(provider.getBookContent(OLD_MARKED)).rejects.toThrow();
    await expect(provider.getBookCover(OLD_MARKED)).rejects.toThrow();
    await expect(provider.getDownloadState(OLD_MARKED)).resolves.toBe('not_downloaded');
  });

  it('leaves an unmarked one served from the same cache', async () => {
    const provider = pcloudBacked();

    await expect(provider.getBookContent(OLD_PLAIN)).resolves.toEqual({ content: `${OLD_PLAIN} text` });
    await expect(provider.getDownloadState(OLD_PLAIN)).resolves.toBe('downloaded');
    await expect(provider.getBook(OLD_PLAIN)).resolves.toMatchObject({ id: OLD_PLAIN });
  });

  it('repairs the manifest rather than the download: content and sources stay', async () => {
    await pcloudBacked().listBooks(1, 20);

    await expect(cache.getCachedBook(OLD_MARKED)).resolves.toMatchObject({ nsfw: true });
    await expect(cache.getCachedBook(OLD_PLAIN)).resolves.toMatchObject({ nsfw: false });
    await expect(cache.getCachedBookContent(OLD_MARKED)).resolves.toEqual({
      content: `${OLD_MARKED} text`
    });
    await expect(cache.getCachedCover(OLD_MARKED)).resolves.toBeInstanceOf(Blob);
    await expect(cache.listCachedSources(OLD_MARKED)).resolves.toHaveLength(1);
    const [manifest] = (await cache.listDownloadedManifests()).filter(
      (entry) => entry.book.id === OLD_MARKED
    );
    expect(manifest.size_bytes).toBe(1024);
    expect(manifest.downloaded_at).toBe('2026-07-10T12:00:00Z');
  });

  it('asks the device for the marks once, however many reads follow', async () => {
    const provider = pcloudBacked();

    await provider.listBooks(1, 20);
    await provider.listDownloadedBookEntries();
    await provider.getDownloadState(OLD_PLAIN);
    await expect(provider.getBook(OLD_MARKED)).rejects.toThrow();

    expect(localNsfwMarks).toHaveBeenCalledTimes(1);
  });

  it('keeps serving every pre-mark download when the device holds no listing', async () => {
    const provider = pcloudBacked({ localNsfwMarks: () => Promise.resolve(null) });

    const page = await provider.listBooks(1, 20);
    expect(page.items.map((book) => book.id).sort()).toEqual([OLD_MARKED, OLD_PLAIN]);
    expect((await cache.getCachedBook(OLD_MARKED))?.nsfw).toBeUndefined();
  });

  it('does not restore a download removed while the marks were read', async () => {
    localNsfwMarks.mockImplementationOnce(async () => {
      await cache.removeDownloadedBook(OLD_MARKED);
      return new Map([
        [OLD_MARKED, { nsfw: true }],
        [OLD_PLAIN, { nsfw: false }]
      ]);
    });

    await pcloudBacked().listBooks(1, 20);

    await expect(cache.getCachedBook(OLD_MARKED)).resolves.toBeNull();
  });

  it('writes nothing when the device changes shelves mid-pass, and repairs the new one', async () => {
    localNsfwMarks.mockImplementationOnce(async () => {
      connectTo(SERVER_B, SHELF_B);
      return new Map([
        [OLD_MARKED, { nsfw: true }],
        [OLD_PLAIN, { nsfw: false }]
      ]);
    });
    const provider = pcloudBacked();

    await provider.getDownloadState(OLD_PLAIN);
    expect((await cache.getCachedBook(OLD_MARKED))?.nsfw).toBeUndefined();

    expect((await provider.listBooks(1, 20)).items.map((book) => book.id)).toEqual([OLD_PLAIN]);
  });

  it('repairs on a later read once the listing has arrived', async () => {
    localNsfwMarks.mockResolvedValueOnce(null);
    const provider = pcloudBacked();

    expect((await provider.listBooks(1, 20)).items.map((book) => book.id).sort()).toEqual([
      OLD_MARKED,
      OLD_PLAIN
    ]);

    expect((await provider.listBooks(1, 20)).items.map((book) => book.id)).toEqual([OLD_PLAIN]);
    await expect(provider.getBook(OLD_MARKED)).rejects.toThrow();
  });
});

describe('MobileBookshelfProvider — device-local reading history', () => {
  let cache: InMemoryMobileBookCache;

  beforeEach(() => {
    cache = new InMemoryMobileBookCache();
    addReadHistoryMock.mockReset().mockResolvedValue(undefined);
    clearReadHistoryMock.mockReset().mockResolvedValue(undefined);
    getReadHistoryIDsMock.mockReset().mockResolvedValue([]);
  });

  function makeProvider(remote: Partial<BookshelfReader>, isOnline = () => true): MobileBookshelfProvider {
    return new MobileBookshelfProvider(remote as BookshelfReader, cache, isOnline);
  }

  it('records into device storage without calling the remote, even offline', async () => {
    const addReadHistory = vi.fn();
    const provider = makeProvider({ addReadHistory }, () => false);

    await provider.addReadHistory('book-1');

    expect(addReadHistoryMock).toHaveBeenCalledWith('book-1');
    expect(addReadHistory).not.toHaveBeenCalled();
  });

  it('clears device storage without calling the remote', async () => {
    const clearReadHistory = vi.fn();
    const provider = makeProvider({ clearReadHistory });

    await provider.clearReadHistory();

    expect(clearReadHistoryMock).toHaveBeenCalledTimes(1);
    expect(clearReadHistory).not.toHaveBeenCalled();
  });

  it('resolves history books from the offline cache when the device is offline', async () => {
    await seedDownloadedBook(cache, 'book-1');
    getReadHistoryIDsMock.mockResolvedValue(['book-1']);
    const listBooks = vi.fn();
    const provider = makeProvider({ listBooks }, () => false);

    const books = await provider.listReadHistoryBooks();

    expect(books.map((book) => book.id)).toEqual(['book-1']);
    expect(listBooks).not.toHaveBeenCalled();
  });

  it('drops history entries whose book no longer exists', async () => {
    getReadHistoryIDsMock.mockResolvedValue(['book-1', 'gone']);
    const listBooks = vi.fn().mockResolvedValue({
      items: [makeBook('book-1')],
      total: 1,
      page: 1,
      pageSize: 20
    } satisfies PaginatedBooks);
    const provider = makeProvider({ listBooks });

    const books = await provider.listReadHistoryBooks();

    expect(books.map((book) => book.id)).toEqual(['book-1']);
  });
});


describe('MobileBookshelfProvider — (server, shelf) scoping', () => {
  let cache: InMemoryMobileBookCache;

  beforeEach(() => {
    cache = new InMemoryMobileBookCache();
    connectTo(SERVER_A, SHELF_A);
  });

  function makeProvider(remote: Partial<BookshelfReader>): MobileBookshelfProvider {
    return new MobileBookshelfProvider(remote as BookshelfReader, cache, () => true);
  }

  function noBundle() {
    return vi.fn().mockRejectedValue(new Error('bundle unavailable'));
  }

  it('does not reuse a memoized cover object URL for the same book id on another shelf', async () => {
    await seedDownloadedBook(cache, 'book-1');
    await cache.saveCachedCover('book-1', new Blob(['cover'], { type: 'image/jpeg' }));

    let created = 0;
    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:mock-${(created += 1)}`);
    const provider = makeProvider({});

    const [onShelfA] = await provider.listDownloadedBookEntries();
    expect(onShelfA.book.cover_url).toBe('blob:mock-1');

    connectTo(SERVER_A, SHELF_B);
    const [onShelfB] = await provider.listDownloadedBookEntries();
    expect(onShelfB.book.cover_url).toBe('blob:mock-2');

    connectTo(SERVER_A, SHELF_A);
    const [backOnShelfA] = await provider.listDownloadedBookEntries();
    expect(backOnShelfA.book.cover_url).toBe('blob:mock-1');

    createObjectURLSpy.mockRestore();
  });

  it('memoizes covers per server, not just per shelf name', async () => {
    await seedDownloadedBook(cache, 'book-1');
    await cache.saveCachedCover('book-1', new Blob(['cover'], { type: 'image/jpeg' }));

    let created = 0;
    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:mock-${(created += 1)}`);
    const provider = makeProvider({});

    await provider.listDownloadedBookEntries();
    connectTo(SERVER_B, SHELF_A);
    const [onServerB] = await provider.listDownloadedBookEntries();
    expect(onServerB.book.cover_url).toBe('blob:mock-2');

    createObjectURLSpy.mockRestore();
  });

  it('discards a download when the shelf changes while it is in flight', async () => {
    const provider = makeProvider({
      getBook: vi.fn().mockImplementation(async () => {
        connectTo(SERVER_A, SHELF_B);
        return makeBook('book-1');
      }),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi.fn().mockResolvedValue('source text')
    });

    await expect(provider.downloadBook('book-1')).rejects.toThrow(DOWNLOAD_SHELF_CHANGED_ERROR);

    expect(await cache.listDownloadedManifests()).toEqual([]);
    expect(await cache.getCachedBookContent('book-1')).toBeNull();
  });

  it('downloads the illustrations the text references and reads them back offline', async () => {
    const getSourceAsset = vi
      .fn()
      .mockImplementation(async (_book: string, _source: string, name: string) =>
        new Blob([`bytes of ${name}`], { type: 'image/png' })
      );
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi
        .fn()
        .mockResolvedValue(
          'before\n\n![a](assets/img-0001.png)\n\n![b](assets/img-0002.png)\n\n![again](assets/img-0001.png)\n\n![no](https://example.com/x.png)'
        ),
      getSourceAssetsBundle: noBundle(),
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    expect(getSourceAsset.mock.calls.map((call) => call[2])).toEqual(['img-0001.png', 'img-0002.png']);

    const offline = new MobileBookshelfProvider(
      { getSourceAsset, getSourceAssetsBundle: noBundle() } as unknown as BookshelfReader,
      cache,
      () => false
    );
    const blob = await offline.getSourceAsset('book-1', 'src-1', 'img-0001.png');
    expect(await blob.text()).toBe('bytes of img-0001.png');

    const [manifest] = await cache.listDownloadedManifests();
    expect(manifest.size_breakdown?.assets).toBeGreaterThan(0);
  });

  it('counts every illustration stored concurrently in the download size', async () => {
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi
        .fn()
        .mockResolvedValue('![a](assets/a.png)\n\n![b](assets/b.png)\n\n![c](assets/c.png)'),
      getSourceAssetsBundle: noBundle(),
      getSourceAsset: vi.fn().mockImplementation(async () => new Blob(['0123456789'], { type: 'image/png' }))
    });

    await provider.downloadBook('book-1');

    const [manifest] = await cache.listDownloadedManifests();
    expect(manifest.size_breakdown?.assets).toBe(30);
  });

  it('stops storing illustrations once the shelf switches mid-download', async () => {
    const getSourceAsset = vi.fn().mockImplementation(async () => {
      connectTo(SERVER_A, SHELF_B);
      return new Blob(['img'], { type: 'image/png' });
    });
    const saveCachedAsset = vi.spyOn(cache, 'saveCachedAsset');
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi.fn().mockResolvedValue('![a](assets/img-0001.png)\n\n![b](assets/img-0002.png)'),
      getSourceAssetsBundle: noBundle(),
      getSourceAsset
    });

    await expect(provider.downloadBook('book-1')).rejects.toThrow(DOWNLOAD_SHELF_CHANGED_ERROR);
    expect(saveCachedAsset).not.toHaveBeenCalled();
  });

  it('downloads an indented list image that the Markdown reader renders', async () => {
    const getSourceAsset = vi.fn().mockResolvedValue(new Blob(['map'], { type: 'image/png' }));
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi.fn().mockResolvedValue('- Floor plan\n  ![map](assets/map.png)'),
      getSourceAssetsBundle: noBundle(),
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    expect(getSourceAsset).toHaveBeenCalledWith('book-1', 'src-1', 'map.png');
    expect(await cache.getCachedAsset('book-1', 'src-1', 'map.png')).not.toBeNull();
  });

  it('uses the current source format when deciding to fetch illustrations', async () => {
    const getSourceAsset = vi.fn().mockResolvedValue(new Blob(['image'], { type: 'image/png' }));
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', {
        format: 'txt',
        current_source: 'src-1'
      })),
      listSources: vi.fn().mockResolvedValue([{
        ...makeSource('src-1'),
        schema_version: 1,
        format: 'md'
      }]),
      getBookContent: vi.fn().mockResolvedValue({ content: '![map](assets/map.png)' }),
      getSourceContent: vi.fn().mockResolvedValue('![map](assets/map.png)'),
      getSourceAssetsBundle: noBundle(),
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    expect(getSourceAsset).toHaveBeenCalledWith('book-1', 'src-1', 'map.png');
  });

  it('does not fetch illustrations for a plain-text book', async () => {
    const getSourceAsset = vi.fn();
    const getSourceAssetsBundle = noBundle();
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'txt' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi.fn().mockResolvedValue('![a](assets/img-0001.png)'),
      getSourceAssetsBundle,
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    expect(getSourceAssetsBundle).not.toHaveBeenCalled();
    expect(getSourceAsset).not.toHaveBeenCalled();
  });

  function pdfRemote(getSourceAsset: BookshelfReader['getSourceAsset']): Partial<BookshelfReader> {
    return {
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'txt', current_source: 'src-pdf' })),
      listSources: vi.fn().mockResolvedValue([
        { ...makeSource('src-txt'), format: 'txt' },
        { ...makeSource('src-pdf'), format: 'pdf' }
      ]),
      getBookContent: vi.fn().mockResolvedValue({ content: '' }),
      getSourceContent: vi.fn().mockImplementation(async (_book: string, source: string) =>
        source === 'src-pdf' ? 'manual.pdf\n' : 'plain text'
      ),
      getSourceAssetsBundle: noBundle(),
      getSourceAsset
    };
  }

  it('downloads the original file of a current pdf source and reads it back offline', async () => {
    const pdf = new Blob(['%PDF-1.7 manual'], { type: 'application/pdf' });
    const getSourceAsset = vi.fn().mockResolvedValue(pdf);
    const provider = makeProvider(pdfRemote(getSourceAsset));

    await provider.downloadBook('book-1');

    expect(getSourceAsset.mock.calls).toEqual([['book-1', 'src-pdf', 'manual.pdf']]);
    const offline = new MobileBookshelfProvider({} as BookshelfReader, cache, () => false);
    const stored = await offline.getSourceAsset('book-1', 'src-pdf', 'manual.pdf');
    expect(await stored.text()).toBe('%PDF-1.7 manual');
    const [manifest] = await cache.listDownloadedManifests();
    expect(manifest.size_breakdown?.assets).toBe(pdf.size);
    expect(manifest.size_bytes).toBeGreaterThanOrEqual(pdf.size);
  });

  it('downloads the original of a current file source', async () => {
    const getSourceAsset = vi.fn().mockResolvedValue(new Blob(['any bytes']));
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'file', current_source: 'src-file' })),
      listSources: vi.fn().mockResolvedValue([{ ...makeSource('src-file'), format: 'file' }]),
      getBookContent: vi.fn().mockResolvedValue({ content: '' }),
      getSourceContent: vi.fn().mockResolvedValue('book.xyz\n'),
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    expect(getSourceAsset.mock.calls).toEqual([['book-1', 'src-file', 'book.xyz']]);
    expect(await (await cache.getCachedAsset('book-1', 'src-file', 'book.xyz'))?.text()).toBe('any bytes');
  });

  it('leaves a pdf book undownloaded when its file fails, and a retry completes it', async () => {
    const getSourceAsset = vi.fn()
      .mockRejectedValueOnce(new Error('connection reset'))
      .mockResolvedValue(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    const provider = makeProvider(pdfRemote(getSourceAsset));

    await expect(provider.downloadBook('book-1')).rejects.toThrow('connection reset');
    expect(await cache.getDownloadState('book-1')).toBe('not_downloaded');
    expect(await cache.getCachedAsset('book-1', 'src-pdf', 'manual.pdf')).toBeNull();

    await provider.downloadBook('book-1');
    expect(await cache.getDownloadState('book-1')).toBe('downloaded');
    expect(await cache.getCachedAsset('book-1', 'src-pdf', 'manual.pdf')).not.toBeNull();
  });

  it('completes the download when an illustration fails', async () => {
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi.fn().mockResolvedValue('![a](assets/img-0001.png)'),
      getSourceAssetsBundle: noBundle(),
      getSourceAsset: vi.fn().mockRejectedValue(new Error('boom'))
    });

    await provider.downloadBook('book-1');

    expect((await cache.listDownloadedManifests()).map((m) => m.book.id)).toEqual(['book-1']);
    expect(await cache.getCachedAsset('book-1', 'src-1', 'img-0001.png')).toBeNull();
  });

  it('bounds how many illustrations are fetched at a time', async () => {
    let inFlight = 0;
    let peak = 0;
    const getSourceAsset = vi.fn().mockImplementation(async () => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 0));
      inFlight -= 1;
      return new Blob(['bytes'], { type: 'image/png' });
    });

    const links = Array.from({ length: 12 }, (_, i) => `![](assets/img-${i}.png)`).join('\n\n');
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi.fn().mockResolvedValue(links),
      getSourceAssetsBundle: noBundle(),
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    expect(getSourceAsset).toHaveBeenCalledTimes(12);
    expect(peak).toBeLessThanOrEqual(3);
  });

  it('completes the download when storing an illustration fails', async () => {
    const failingCache = new InMemoryMobileBookCache();
    failingCache.saveCachedAsset = vi.fn().mockRejectedValue(new Error('name too long'));

    const provider = new MobileBookshelfProvider(
      {
        getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
        listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
        getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
        getSourceContent: vi.fn().mockResolvedValue('![a](assets/img-0001.png)'),
        getSourceAssetsBundle: noBundle(),
        getSourceAsset: vi.fn().mockResolvedValue(new Blob(['bytes'], { type: 'image/png' }))
      } as unknown as BookshelfReader,
      failingCache,
      () => true
    );

    await provider.downloadBook('book-1');

    expect((await failingCache.listDownloadedManifests()).map((m) => m.book.id)).toEqual(['book-1']);
    expect((await failingCache.listDownloadedManifests())[0].size_breakdown?.assets).toBe(0);
  });

  it('does not mark a book downloaded when its content fails to persist', async () => {
    const failingCache = new InMemoryMobileBookCache();
    failingCache.saveCachedBookContent = vi.fn().mockRejectedValue(new Error('disk full'));

    const provider = new MobileBookshelfProvider(
      {
        getBook: vi.fn().mockResolvedValue(makeBook('book-1')),
        listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
        getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
        getSourceContent: vi.fn().mockResolvedValue('source text')
      } as unknown as BookshelfReader,
      failingCache,
      () => true
    );

    await expect(provider.downloadBook('book-1')).rejects.toThrow('disk full');
    expect(await failingCache.listDownloadedManifests()).toEqual([]);
    expect(await failingCache.getDownloadState('book-1')).toBe('not_downloaded');
  });

  it('completes a download when the shelf is unchanged', async () => {
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1')),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi.fn().mockResolvedValue('source text')
    });

    await provider.downloadBook('book-1');

    expect((await cache.listDownloadedManifests()).map((m) => m.book.id)).toEqual(['book-1']);
    expect(await cache.getCachedBookContent('book-1')).toEqual({ content: 'text' });
  });
});

describe('MobileBookshelfProvider — asset bundle download', () => {
  let cache: InMemoryMobileBookCache;

  beforeEach(() => {
    cache = new InMemoryMobileBookCache();
    connectTo(SERVER_A, SHELF_A);
  });

  function makeProvider(remote: Partial<BookshelfReader>): MobileBookshelfProvider {
    return new MobileBookshelfProvider(remote as BookshelfReader, cache, () => true);
  }

  it('takes the whole-bundle path when the backend offers it, storing each figure', async () => {
    const zip = zipSync({
      'img-0001.png': strToU8('bytes of img-0001.png'),
      'img-0002.png': strToU8('bytes of img-0002.png')
    });
    const getSourceAssetsBundle = vi
      .fn()
      .mockResolvedValue(new Blob([zip], { type: 'application/zip' }));
    const getSourceAsset = vi.fn();
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi
        .fn()
        .mockResolvedValue(
          '![a](assets/img-0001.png)\n\n![b](assets/img-0002.png)\n\n![c](assets/img-0003.png)'
        ),
      getSourceAssetsBundle,
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    expect(getSourceAssetsBundle).toHaveBeenCalledWith('book-1', 'src-1', [
      'img-0001.png',
      'img-0002.png',
      'img-0003.png'
    ]);
    expect(getSourceAsset).not.toHaveBeenCalled();

    const first = await cache.getCachedAsset('book-1', 'src-1', 'img-0001.png');
    expect(await first!.text()).toBe('bytes of img-0001.png');
    expect(first!.type).toBe('image/png');
    expect(await (await cache.getCachedAsset('book-1', 'src-1', 'img-0002.png'))!.text()).toBe(
      'bytes of img-0002.png'
    );
    expect(await cache.getCachedAsset('book-1', 'src-1', 'img-0003.png')).toBeNull();

    const [manifest] = await cache.listDownloadedManifests();
    expect(manifest.size_breakdown?.assets).toBeGreaterThan(0);
  });

  it('splits a large source into bounded bundle requests', async () => {
    const getSourceAssetsBundle = vi
      .fn()
      .mockImplementation(async (_book: string, _source: string, names: string[]) => {
        const files: Record<string, Uint8Array> = {};
        for (const name of names) {
          files[name] = strToU8(`bytes of ${name}`);
        }
        return new Blob([zipSync(files)], { type: 'application/zip' });
      });
    const getSourceAsset = vi.fn();
    const links = Array.from({ length: 20 }, (_, i) => `![](assets/img-${i}.png)`).join('\n\n');
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi.fn().mockResolvedValue(links),
      getSourceAssetsBundle,
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    const requested = getSourceAssetsBundle.mock.calls.map((call) => call[2] as string[]);
    expect(requested).toHaveLength(2);
    expect(Math.max(...requested.map((names) => names.length))).toBeLessThanOrEqual(16);
    expect(getSourceAsset).not.toHaveBeenCalled();

    const allRequested = requested.flat();
    expect(new Set(allRequested).size).toBe(20);
    for (let i = 0; i < 20; i += 1) {
      expect(await cache.getCachedAsset('book-1', 'src-1', `img-${i}.png`)).not.toBeNull();
    }
  });

  it('falls back to per-file fetches when the bundle request fails', async () => {
    const getSourceAssetsBundle = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const getSourceAsset = vi
      .fn()
      .mockImplementation(async (_book: string, _source: string, name: string) =>
        new Blob([`bytes of ${name}`], { type: 'image/png' })
      );
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi
        .fn()
        .mockResolvedValue('![a](assets/img-0001.png)\n\n![b](assets/img-0002.png)'),
      getSourceAssetsBundle,
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    expect(getSourceAssetsBundle).toHaveBeenCalledTimes(1);
    expect(getSourceAsset.mock.calls.map((call) => call[2]).sort()).toEqual([
      'img-0001.png',
      'img-0002.png'
    ]);
    expect(await (await cache.getCachedAsset('book-1', 'src-1', 'img-0001.png'))!.text()).toBe(
      'bytes of img-0001.png'
    );
    expect((await cache.listDownloadedManifests()).map((m) => m.book.id)).toEqual(['book-1']);
  });

  it('falls back to per-file fetches when the bundle is a malformed archive', async () => {
    const getSourceAssetsBundle = vi
      .fn()
      .mockResolvedValue(new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'application/zip' }));
    const getSourceAsset = vi.fn().mockResolvedValue(new Blob(['fallback'], { type: 'image/png' }));
    const provider = makeProvider({
      getBook: vi.fn().mockResolvedValue(makeBook('book-1', { format: 'md' })),
      listSources: vi.fn().mockResolvedValue([makeSource('src-1')]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'text' }),
      getSourceContent: vi.fn().mockResolvedValue('![a](assets/img-0001.png)'),
      getSourceAssetsBundle,
      getSourceAsset
    });

    await provider.downloadBook('book-1');

    expect(getSourceAsset).toHaveBeenCalledWith('book-1', 'src-1', 'img-0001.png');
    expect(await cache.getCachedAsset('book-1', 'src-1', 'img-0001.png')).not.toBeNull();
  });

  it('forwards a bundle request to the remote while online', async () => {
    const bundle = new Blob([zipSync({})], { type: 'application/zip' });
    const getSourceAssetsBundle = vi.fn().mockResolvedValue(bundle);
    const provider = makeProvider({ getSourceAssetsBundle });

    await expect(provider.getSourceAssetsBundle('book-1', 'src-1', ['a.png'])).resolves.toBe(bundle);
    expect(getSourceAssetsBundle).toHaveBeenCalledWith('book-1', 'src-1', ['a.png']);
  });

  it('rejects a bundle request offline without touching the remote', async () => {
    const getSourceAssetsBundle = vi.fn();
    const provider = new MobileBookshelfProvider(
      { getSourceAssetsBundle } as unknown as BookshelfReader,
      cache,
      () => false
    );

    await expect(provider.getSourceAssetsBundle('book-1', 'src-1', ['a.png'])).rejects.toThrow();
    expect(getSourceAssetsBundle).not.toHaveBeenCalled();
  });
});

describe('MobileBookshelfProvider — manual shelf refresh', () => {
  function makeProvider(remote: Partial<BookshelfReader>): MobileBookshelfProvider {
    return new MobileBookshelfProvider(remote as BookshelfReader, new InMemoryMobileBookCache(), () => true);
  }

  it('reports no support when the backend refreshes its own listing', async () => {
    const provider = makeProvider({});

    await expect(provider.refreshShelf()).resolves.toBeUndefined();
  });

  it('delegates to a backend whose listing is updated by hand', async () => {
    const refreshShelf = vi.fn().mockResolvedValue(undefined);
    const provider = makeProvider({
      refreshShelf
    });

    await provider.refreshShelf();

    expect(refreshShelf).toHaveBeenCalledTimes(1);
  });

  it('passes through what the backend found', async () => {
    const provider = makeProvider({
      refreshShelf: async () => ({ bookCount: 12, folderCount: 3 })
    });

    await expect(provider.refreshShelf()).resolves.toEqual({ bookCount: 12, folderCount: 3 });
  });

  it('surfaces a failed update instead of reporting success', async () => {
    const provider = makeProvider({
      refreshShelf: async () => {
        throw unreachableError();
      }
    });

    await expect(provider.refreshShelf()).rejects.toBeInstanceOf(TypeError);
  });
});

describe('MobileBookshelfProvider — persistent cover cache', () => {
  let cache: InMemoryMobileBookCache;
  let coverCache: InMemoryMobileCoverCache;

  beforeEach(() => {
    cache = new InMemoryMobileBookCache();
    coverCache = new InMemoryMobileCoverCache();
    connectTo(SERVER_A, SHELF_A);
  });

  function makeProvider(remote: Partial<BookshelfReader>, isOnline = () => true): MobileBookshelfProvider {
    return new MobileBookshelfProvider(remote as BookshelfReader, cache, isOnline, coverCache);
  }

  it('returns the cover from the persistent cache when the download cache misses', async () => {
    await coverCache.setCover('book-1', new Blob(['cached-cover'], { type: 'image/png' }));
    const getBookCover = vi.fn();
    const provider = makeProvider({ getBookCover });

    const result = await provider.getBookCover('book-1');
    expect(await result.text()).toBe('cached-cover');
    expect(getBookCover).not.toHaveBeenCalled();
  });

  it('fetches from remote and writes through to the persistent cache on a full miss', async () => {
    const getBookCover = vi.fn().mockResolvedValue(new Blob(['remote-cover'], { type: 'image/jpeg' }));
    const provider = makeProvider({ getBookCover });

    const result = await provider.getBookCover('book-1');
    expect(await result.text()).toBe('remote-cover');
    expect(getBookCover).toHaveBeenCalledTimes(1);

    await vi.waitFor(async () => {
      expect(await coverCache.getCover('book-1')).not.toBeNull();
    });
    const persisted = await coverCache.getCover('book-1');
    expect(await persisted!.text()).toBe('remote-cover');
  });

  it('prefers the download cache over the persistent cover cache', async () => {
    await seedDownloadedBook(cache, 'book-1');
    await cache.saveCachedCover('book-1', new Blob(['download-cover'], { type: 'image/jpeg' }));
    await coverCache.setCover('book-1', new Blob(['persistent-cover'], { type: 'image/png' }));

    const provider = makeProvider({});
    const result = await provider.getBookCover('book-1');
    expect(await result.text()).toBe('download-cover');
  });

  it('does not block on a cache write failure', async () => {
    coverCache.setCover = vi.fn().mockRejectedValue(new Error('disk full'));
    const getBookCover = vi.fn().mockResolvedValue(new Blob(['cover'], { type: 'image/jpeg' }));
    const provider = makeProvider({ getBookCover });

    const result = await provider.getBookCover('book-1');
    expect(await result.text()).toBe('cover');
  });
});

describe('MobileBookshelfProvider shelf fallback', () => {
  it('reports the shelf chosen during connection setup', () => {
    const provider = new MobileBookshelfProvider(
      {} as BookshelfReader,
      new InMemoryMobileBookCache()
    );

    connectTo(SERVER_A, SHELF_A);
    expect(provider.getPersistedShelfID()).toBe(SHELF_A);

    connectTo(SERVER_B, SHELF_B);
    expect(provider.getPersistedShelfID()).toBe(SHELF_B);
  });
});


describe('MobileBookshelfProvider comics', () => {
  beforeEach(() => connectTo(SERVER_A, SHELF_A));

  function setup() {
    const cache = new InMemoryMobileBookCache();
    let online = true;
    const pages = [
      { name: 'random-z.png', missing: false },
      { name: 'lost.png', missing: true },
      { name: 'random-a.webp', missing: false }
    ];
    const remote = {
      getBook: vi.fn().mockResolvedValue(makeBook('comic', { format: 'images', current_source: 'pages' })),
      listSources: vi.fn().mockResolvedValue([{ ...makeSource('pages'), format: 'images', page_direction: 'rtl' }]),
      getBookContent: vi.fn().mockResolvedValue({ content: 'random-z.png\nlost.png\nrandom-a.webp' }),
      getSourceContent: vi.fn().mockResolvedValue('random-z.png\nlost.png\nrandom-a.webp'),
      getSourcePages: vi.fn().mockResolvedValue({ pages, unlisted: ['unused.png'] }),
      getSourceAssetsBundle: vi.fn().mockResolvedValue(new Blob([zipSync({
        'random-z.png': strToU8('first'), 'random-a.webp': strToU8('last')
      })])),
      getSourceAsset: vi.fn().mockRejectedValue(new Error('network failed'))
    };
    const provider = new MobileBookshelfProvider(remote as unknown as BookshelfReader, cache, () => online);
    return { cache, provider, remote, pages, offline: () => { online = false; } };
  }

  it('downloads the ordered page list and assets.zip, then reads every available page and progress offline', async () => {
    const { provider, remote, pages, offline, cache } = setup();
    await provider.downloadBook('comic');
    expect(remote.getSourceAssetsBundle).toHaveBeenCalledWith('comic', 'pages', ['random-z.png', 'random-a.webp']);
    expect(remote.getSourceAsset).not.toHaveBeenCalled();
    offline();
    expect(await provider.getSourcePages('comic', 'pages')).toEqual({ pages, unlisted: ['unused.png'] });
    expect((await provider.getSource('comic', 'pages')).page_direction).toBe('rtl');
    expect(await (await provider.getSourceAsset('comic', 'pages', 'random-z.png')).text()).toBe('first');
    expect(await (await provider.getSourceAsset('comic', 'pages', 'random-a.webp')).text()).toBe('last');
    await expect(provider.getSourceAsset('comic', 'pages', 'lost.png')).rejects.toThrow();
    await provider.saveReadProgress('comic', { char_offset: 2 });
    expect(await provider.getReadProgress('comic')).toMatchObject({ char_offset: 2 });
    expect((await cache.listDownloadedManifests())[0].size_breakdown?.assets).toBe(9);
  });

  it('does not report a complete download if a present page is absent from the bundle and cannot be fetched', async () => {
    const { provider, remote, cache } = setup();
    remote.getSourceAssetsBundle.mockResolvedValue(new Blob([zipSync({ 'random-z.png': strToU8('first') })]));
    await expect(provider.downloadBook('comic')).rejects.toThrow('network failed');
    expect(await cache.getDownloadState('comic')).toBe('not_downloaded');
  });

  it('rejects a shelf switch while fetching the page list before writing any assets', async () => {
    const { provider, remote, cache } = setup();
    remote.getSourcePages.mockImplementation(async () => {
      connectTo(SERVER_A, SHELF_B);
      return { pages: [{ name: 'first.png', missing: false }], unlisted: [] };
    });
    await expect(provider.downloadBook('comic')).rejects.toThrow(DOWNLOAD_SHELF_CHANGED_ERROR);
    expect(remote.getSourceAssetsBundle).not.toHaveBeenCalled();
    expect(await cache.listDownloadedManifests()).toEqual([]);
  });

  it('writes no page once the shelf switches during the bundle download', async () => {
    const { provider, remote, cache } = setup();
    const saveCachedAsset = vi.spyOn(cache, 'saveCachedAsset');
    const bundle = await remote.getSourceAssetsBundle();
    remote.getSourceAssetsBundle.mockImplementation(async () => {
      connectTo(SERVER_A, SHELF_B);
      return bundle;
    });
    await expect(provider.downloadBook('comic')).rejects.toThrow(DOWNLOAD_SHELF_CHANGED_ERROR);
    expect(saveCachedAsset).not.toHaveBeenCalled();
    expect(remote.getSourceAsset).not.toHaveBeenCalled();
  });
});

describe('MobileBookshelfProvider downloadSource', () => {
  const cachedText = async (format: SourceMeta['format'], content: string) => {
    connectTo(SERVER_A, SHELF_A);
    const cache = new InMemoryMobileBookCache();
    await cache.saveDownloadedBook({
      book: makeBook('b1', { title: 'A/B' }),
      sources: [{ ...makeSource('src-1'), format }],
      downloadedAt: '2026-01-01T00:00:00Z',
      shelfId: SHELF_A
    } as unknown as Parameters<typeof cache.saveDownloadedBook>[0]);
    await cache.saveCachedSourceContent('b1', 'src-1', content);
    return cache;
  };
  const offline = (cache: InMemoryMobileBookCache) =>
    new MobileBookshelfProvider({} as BookshelfReader, cache, () => false, new InMemoryMobileCoverCache());

  it('exports a downloaded text while offline', async () => {
    const { blob, name } = await offline(await cachedText('txt', 'body')).downloadSource('b1', 'src-1');
    expect([name, blob.size]).toEqual(['A-B.txt', 4]);
  });

  it('exports a downloaded PDF original while offline', async () => {
    const cache = await cachedText('pdf', 'scan.pdf\n');
    const original = new Blob(['%PDF-']);
    await cache.saveCachedAsset('b1', 'src-1', 'scan.pdf', original);
    await expect(offline(cache).downloadSource('b1', 'src-1')).resolves.toEqual({ blob: original, name: 'A-B.pdf' });
  });

  it('exports each version under a name of its own, the current one under the title alone', async () => {
    const cache = await cachedText('txt', 'one');
    await cache.saveDownloadedBook({
      book: makeBook('b1', { title: 'A/B', current_source: 'src-1' }),
      sources: [
        { ...makeSource('src-1'), format: 'txt' },
        { ...makeSource('src-2'), format: 'txt' },
        { ...makeSource('src-3'), format: 'md' },
        { ...makeSource('src-4'), format: 'file' }
      ],
      downloaded_at: '2026-01-01T00:00:00Z'
    });
    await cache.saveCachedSourceContent('b1', 'src-2', 'two');
    await cache.saveCachedSourceContent('b1', 'src-3', 'three');
    await cache.saveCachedSourceContent('b1', 'src-4', 'notes.TXT');
    await cache.saveCachedAsset('b1', 'src-4', 'notes.TXT', new Blob(['four']));
    const provider = offline(cache);

    const names = await Promise.all(['src-1', 'src-2', 'src-3', 'src-4'].map(async (id) =>
      (await provider.downloadSource('b1', id)).name
    ));
    expect(names).toEqual(['A-B.txt', 'A-B (src-2).txt', 'A-B.md', 'A-B (src-4).TXT']);
  });

  it.each([['book.xyz', 'A-B.xyz'], ['README', 'A-B']])('exports the file original %s as %s', async (stored, name) => {
    const cache = await cachedText('file', `${stored}\n`);
    const original = new Blob(['any bytes']);
    await cache.saveCachedAsset('b1', 'src-1', stored, original);
    await expect(offline(cache).downloadSource('b1', 'src-1')).resolves.toEqual({ blob: original, name });
  });

  it('refuses an offline export that would drop pictures', async () => {
    for (const [format, content] of [['md', '![f](assets/fig.png)'], ['images', '1.png\n']] as const) {
      await expect(offline(await cachedText(format, content)).downloadSource('b1', 'src-1'))
        .rejects.toBeInstanceOf(ServerUnreachableError);
    }
  });

  const failing = (cache: InMemoryMobileBookCache, err: Error) => new MobileBookshelfProvider(
    { downloadSource: vi.fn().mockRejectedValue(err) } as Partial<BookshelfReader> as BookshelfReader,
    cache,
    () => true,
    new InMemoryMobileCoverCache()
  );

  it.each([unreachableError(), timeoutError()])('names the unreachable server when nothing is exportable: %s', async (err) => {
    const provider = failing(await cachedText('images', '1.png\n'), err);
    await expect(provider.downloadSource('b1', 'src-1')).rejects.toBeInstanceOf(ServerUnreachableError);
    await expect(provider.downloadSource('not-downloaded', 'src-1')).rejects.toBeInstanceOf(ServerUnreachableError);
  });

  it.each([['txt', 'body'], ['md', '# Title']] as const)('exports a downloaded %s while the server is unreachable', async (format, content) => {
    const { name } = await failing(await cachedText(format, content), unreachableError()).downloadSource('b1', 'src-1');
    expect(name).toBe(`A-B.${format}`);
  });

  it('exports a downloaded PDF original while the server is unreachable', async () => {
    const cache = await cachedText('pdf', 'scan.pdf\n');
    await cache.saveCachedAsset('b1', 'src-1', 'scan.pdf', new Blob(['%PDF-']));
    const { name } = await failing(cache, unreachableError()).downloadSource('b1', 'src-1');
    expect(name).toBe('A-B.pdf');
  });

  it.each([
    statusError(401),
    statusError(404),
    new ApiError('the shelf source is unavailable', { status: 503, code: 'SOURCE_UNAVAILABLE' })
  ])('keeps the answer of a server that responded: %s', async (err) => {
    await expect(failing(await cachedText('images', '1.png\n'), err).downloadSource('b1', 'src-1')).rejects.toBe(err);
  });

  it('passes on a server refusal instead of exporting the cached text', async () => {
    const provider = failing(await cachedText('txt', 'body'), statusError(404));
    await expect(provider.downloadSource('b1', 'src-1')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('MobileBookshelfProvider downloadBookPackage', () => {
  const packaging = (downloadBookPackage: BookshelfReader['downloadBookPackage'], online = true) => new MobileBookshelfProvider(
    { downloadBookPackage } as Partial<BookshelfReader> as BookshelfReader,
    new InMemoryMobileBookCache(),
    () => online,
    new InMemoryMobileCoverCache()
  );

  it('needs the server, because a downloaded copy is not the whole package', async () => {
    const remote = vi.fn().mockRejectedValue(unreachableError());
    await expect(packaging(remote, false).downloadBookPackage('b1')).rejects.toBeInstanceOf(ServerUnreachableError);
    expect(remote).not.toHaveBeenCalled();
    await expect(packaging(remote).downloadBookPackage('b1')).rejects.toBeInstanceOf(ServerUnreachableError);
  });

  it.each([statusError(404), new InterruptedDownloadError()])('passes on %s', async (err) => {
    await expect(packaging(vi.fn().mockRejectedValue(err)).downloadBookPackage('b1')).rejects.toBe(err);
  });
});
