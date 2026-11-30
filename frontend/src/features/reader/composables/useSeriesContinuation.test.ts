// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import type { Book } from '@/types/book';

const store = vi.hoisted(() => ({
  books: undefined as unknown as import('vue').Ref<Book[]>,
  loaded: undefined as unknown as import('vue').Ref<boolean>,
  fetchBooks: vi.fn()
}));
const getReadProgress = vi.hoisted(() => vi.fn());
const runtime = vi.hoisted(() => ({ reader: false }));

vi.mock('@/composables/useBookStore', async () => {
  const { ref: makeRef } = await vi.importActual<typeof import('vue')>('vue');
  store.books = makeRef([]);
  store.loaded = makeRef(false);
  return {
    useBookStore: () => ({ books: store.books, loaded: store.loaded, loading: makeRef(false), fetchBooks: store.fetchBooks })
  };
});
vi.mock('@/providers', () => ({ getBookshelfProvider: () => ({ getReadProgress }) }));
vi.mock('@/providers/runtime', () => ({ isReaderRuntime: () => runtime.reader }));

import { useSeriesContinuation } from './useSeriesContinuation';

const vol = (id: string, index: number): Book => ({ id, title: id, authors: [], tags: [], folders: [], series: { name: 'Saga', index } });

async function settle(): Promise<void> {
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

beforeEach(() => {
  runtime.reader = false;
  store.books.value = [];
  store.loaded.value = false;
  store.fetchBooks.mockReset();
  getReadProgress.mockReset().mockResolvedValue({ char_offset: 0 });
});

describe('useSeriesContinuation', () => {
  it('loads the shelf list only for a book in a series', async () => {
    const current = ref<Book | null>({ ...vol('a', 1), series: undefined });
    useSeriesContinuation(() => current.value);
    await settle();
    expect(store.fetchBooks).not.toHaveBeenCalled();

    current.value = vol('a', 1);
    await settle();
    expect(store.fetchBooks).toHaveBeenCalledOnce();
  });

  it('reports the next volume and whether it was started', async () => {
    store.loaded.value = true;
    store.books.value = [vol('a', 1), vol('b', 2)];
    getReadProgress.mockResolvedValue({ char_offset: 120 });
    const { position, nextBook, nextHasProgress } = useSeriesContinuation(() => store.books.value[0]);
    await settle();

    expect(position.value).toMatchObject({ position: 1, total: 2 });
    expect(nextBook.value?.id).toBe('b');
    expect(getReadProgress).toHaveBeenCalledWith('b');
    expect(nextHasProgress.value).toBe(true);
  });

  it('treats unreadable progress of the next volume as not started', async () => {
    store.loaded.value = true;
    store.books.value = [vol('a', 1), vol('b', 2)];
    getReadProgress.mockRejectedValue(new Error('offline'));
    const { nextHasProgress } = useSeriesContinuation(() => store.books.value[0]);
    await settle();
    expect(nextHasProgress.value).toBe(false);
  });

  it('offers nothing in the standalone reader', async () => {
    runtime.reader = true;
    store.books.value = [vol('a', 1), vol('b', 2)];
    const { position } = useSeriesContinuation(() => store.books.value[0]);
    await settle();
    expect(position.value).toBeNull();
    expect(store.fetchBooks).not.toHaveBeenCalled();
    expect(getReadProgress).not.toHaveBeenCalled();
  });
});
