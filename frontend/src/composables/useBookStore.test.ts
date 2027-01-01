import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const listBooks = vi.fn();

vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({ listBooks })
}));

async function freshStore() {
  vi.resetModules();
  const { ApiError } = await import('@/api/client');
  const { useBookStore } = await import('./useBookStore');
  return {
    ...useBookStore(),
    initializing: () => new ApiError('shelf is initializing', { status: 503 })
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  listBooks.mockReset();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useBookStore', () => {
  it('keeps retrying while the shelf reports it is initializing', async () => {
    const { books, loading, error, shelfInitializing, shelfUnreachable, fetchBooks, initializing } =
      await freshStore();
    listBooks
      .mockRejectedValueOnce(initializing())
      .mockRejectedValueOnce(initializing())
      .mockResolvedValueOnce({ items: [{ id: 'a' }] });

    await fetchBooks();

    expect(shelfInitializing.value).toBe(true);
    expect(loading.value).toBe(true);
    expect(error.value).toBe('');

    await vi.advanceTimersByTimeAsync(3000);
    expect(shelfInitializing.value).toBe(true);

    await vi.advanceTimersByTimeAsync(3000);
    expect(listBooks).toHaveBeenCalledTimes(3);
    expect(books.value).toEqual([{ id: 'a' }]);
    expect(loading.value).toBe(false);
    expect(shelfInitializing.value).toBe(false);
    expect(shelfUnreachable.value).toBe(false);
  });

  it('gives up as unreachable after the auto-retry budget is spent', async () => {
    const { loading, error, shelfInitializing, shelfUnreachable, fetchBooks, initializing } =
      await freshStore();
    listBooks.mockRejectedValue(initializing());

    await fetchBooks();
    await vi.advanceTimersByTimeAsync(3000 * 10);

    expect(listBooks).toHaveBeenCalledTimes(10);
    expect(shelfUnreachable.value).toBe(true);
    expect(shelfInitializing.value).toBe(false);
    expect(loading.value).toBe(false);
    expect(error.value).toBe('');
  });

  it('does not strand the page in loading when a concurrent load succeeds', async () => {
    const { books, loading, error, shelfInitializing, fetchBooks, initializing } =
      await freshStore();
    listBooks.mockRejectedValueOnce(initializing()).mockResolvedValueOnce({ items: [{ id: 'a' }] });

    await Promise.all([fetchBooks(), fetchBooks()]);

    expect(books.value).toEqual([{ id: 'a' }]);
    expect(shelfInitializing.value).toBe(false);
    expect(loading.value).toBe(false);
    expect(error.value).toBe('');

    await vi.advanceTimersByTimeAsync(3000);
    expect(listBooks).toHaveBeenCalledTimes(2);
  });

  it('reports any other failure without retrying', async () => {
    const { loading, error, shelfUnreachable, fetchBooks } = await freshStore();
    listBooks.mockRejectedValue(new Error('boom'));

    await fetchBooks();

    expect(listBooks).toHaveBeenCalledTimes(1);
    expect(loading.value).toBe(false);
    expect(shelfUnreachable.value).toBe(false);
    expect(error.value).toBe('boom');
  });

  it('restarts the retry budget when the user retries by hand', async () => {
    const { shelfUnreachable, fetchBooks, initializing } = await freshStore();
    listBooks.mockRejectedValue(initializing());

    await fetchBooks();
    await vi.advanceTimersByTimeAsync(3000 * 10);
    expect(listBooks).toHaveBeenCalledTimes(10);
    expect(shelfUnreachable.value).toBe(true);

    listBooks.mockReset();
    listBooks.mockResolvedValue({ items: [] });
    await fetchBooks();

    expect(listBooks).toHaveBeenCalledTimes(1);
    expect(shelfUnreachable.value).toBe(false);
  });

  it('marks the books loaded only once a listing has arrived', async () => {
    const { loaded, fetchBooks, initializing } = await freshStore();
    listBooks.mockRejectedValueOnce(initializing()).mockResolvedValueOnce({ items: [] });

    expect(loaded.value).toBe(false);
    await fetchBooks();
    expect(loaded.value).toBe(false);

    await vi.runAllTimersAsync();
    expect(loaded.value).toBe(true);
  });

  it('reports a downloaded-only listing until the full one or an error replaces it', async () => {
    const { downloadedOnly, fetchBooks } = await freshStore();
    const offline = { items: [{ id: 'a' }], downloaded_only: true };

    listBooks.mockResolvedValueOnce(offline);
    await fetchBooks();
    expect(downloadedOnly.value).toBe(true);

    listBooks.mockResolvedValueOnce({ items: [{ id: 'a' }, { id: 'b' }] });
    await fetchBooks();
    expect(downloadedOnly.value).toBe(false);

    listBooks.mockResolvedValueOnce(offline);
    await fetchBooks();
    listBooks.mockRejectedValueOnce(new Error('boom'));
    await fetchBooks();
    expect(downloadedOnly.value).toBe(false);
  });
});

describe('useBookStore overlapping loads', () => {
  async function overlap() {
    const store = await freshStore();
    const older = deferred<unknown>();
    const newer = deferred<unknown>();
    listBooks.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const olderLoad = store.fetchBooks();
    const newerLoad = store.fetchBooks();
    return { ...store, older, newer, olderLoad, newerLoad };
  }

  it('keeps the newer listing when the older one arrives last', async () => {
    const { books, downloadedOnly, loading, older, newer, olderLoad, newerLoad } = await overlap();

    newer.resolve({ items: [{ id: 'b' }] });
    await newerLoad;
    older.resolve({ items: [{ id: 'a' }], downloaded_only: true });
    await olderLoad;

    expect(books.value).toEqual([{ id: 'b' }]);
    expect(downloadedOnly.value).toBe(false);
    expect(loading.value).toBe(false);
  });

  it('stays loading when the older listing arrives first', async () => {
    const { books, loaded, loading, older, newer, olderLoad, newerLoad } = await overlap();

    older.resolve({ items: [{ id: 'a' }] });
    await olderLoad;
    expect(books.value).toEqual([]);
    expect(loaded.value).toBe(false);
    expect(loading.value).toBe(true);

    newer.resolve({ items: [{ id: 'b' }] });
    await newerLoad;
    expect(books.value).toEqual([{ id: 'b' }]);
    expect(loading.value).toBe(false);
  });

  it.each(['boom', '503'])('ignores an older %s failure while the newer load runs', async (kind) => {
    const store = await overlap();
    store.older.reject(kind === '503' ? store.initializing() : new Error(kind));
    await store.olderLoad;

    expect(store.error.value).toBe('');
    expect(store.loading.value).toBe(true);
    expect(store.loaded.value).toBe(false);
    expect(store.shelfInitializing.value).toBe(false);
    expect(store.shelfUnreachable.value).toBe(false);
    await vi.advanceTimersByTimeAsync(3000);
    expect(listBooks).toHaveBeenCalledTimes(2);
  });

  it.each(['success', 'boom', '503'])('keeps the newer retry after an older %s', async (kind) => {
    const store = await overlap();
    store.newer.reject(store.initializing());
    await store.newerLoad;
    listBooks.mockResolvedValueOnce({ items: [{ id: 'b' }] });

    await vi.advanceTimersByTimeAsync(2000);
    if (kind === 'success') store.older.resolve({ items: [{ id: 'a' }] });
    else store.older.reject(kind === '503' ? store.initializing() : new Error(kind));
    await store.olderLoad;

    expect(store.books.value).toEqual([]);
    expect(store.error.value).toBe('');
    expect(store.shelfInitializing.value).toBe(true);
    expect(store.loading.value).toBe(true);

    await vi.advanceTimersByTimeAsync(1000);
    expect(listBooks).toHaveBeenCalledTimes(3);
    expect(store.books.value).toEqual([{ id: 'b' }]);
    expect(store.loading.value).toBe(false);
  });
});
