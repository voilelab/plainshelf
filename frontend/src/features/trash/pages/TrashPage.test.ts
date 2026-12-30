// @vitest-environment jsdom
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book, TrashedBook } from '@/types/book';
import { mount } from '#testing/mount';

const BOOK_ID = '0f3c2b8e-5d1a-4c7e-9b2f-6a8d4e1c7f90';

const mocks = vi.hoisted(() => ({
  listTrashedBooks: vi.fn(),
  restoreTrashedBook: vi.fn(async () => {}),
  shelfAfterRestore: [] as Book[]
}));

vi.mock('vue-router', async () => {
  const { reactive } = await import('vue');
  const route = reactive({ query: {} });
  return {
    useRoute: () => route,
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() })
  };
});

vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({ listTrashedBooks: mocks.listTrashedBooks }),
  bookshelfWriter: () => ({ restoreTrashedBook: mocks.restoreTrashedBook })
}));

vi.mock('@/composables/useWriteAccess', async () => {
  const { ref } = await import('vue');
  return { useWriteAccess: () => ({ writesEnabled: ref(true) }) };
});
vi.mock('@/composables/useBookStore', async () => {
  const { ref } = await import('vue');
  const books = ref<Book[]>([]);
  return {
    useBookStore: () => ({
      books,
      fetchBooks: async () => {
        books.value = mocks.shelfAfterRestore;
      }
    })
  };
});
vi.mock('@/composables/useFolderStore', () => ({ useFolderStore: () => ({ fetchFolders: async () => {} }) }));

const TrashPage = (await import('./TrashPage.vue')).default;

function shelfBook(folders: string[]): Book {
  return { id: BOOK_ID, title: 'River', authors: [], tags: [], folders };
}

function trashed(overrides: Partial<TrashedBook> = {}): TrashedBook {
  return { id: BOOK_ID, title: 'River', authors: [], original_folder: ['fiction', 'quiet'], ...overrides };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    await Promise.resolve();
    await nextTick();
  }
}

function button(host: HTMLElement, label: string): HTMLButtonElement | undefined {
  return [...host.querySelectorAll<HTMLButtonElement>('button')].find((el) => el.textContent?.trim() === label);
}

beforeEach(() => {
  mocks.listTrashedBooks.mockResolvedValue({ books: [trashed()], complete: true });
  mocks.shelfAfterRestore = [shelfBook(['fiction', 'quiet'])];
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TrashPage', () => {
  it('hides Retry while the trash loaded', async () => {
    const { host } = mount(TrashPage);
    await settle();

    expect(button(host, 'Retry')).toBeUndefined();
  });

  it('offers Retry after the trash failed to load', async () => {
    mocks.listTrashedBooks.mockRejectedValueOnce(new Error('offline'));
    const { host } = mount(TrashPage);
    await settle();

    button(host, 'Retry')?.click();
    await settle();

    expect(mocks.listTrashedBooks).toHaveBeenCalledTimes(2);
    expect(button(host, 'Retry')).toBeUndefined();
  });

  it('lists a trashed book without its id', async () => {
    const { host } = mount(TrashPage);
    await settle();

    expect(host.querySelector('.trash-table')?.textContent).toContain('River');
    expect(host.textContent).not.toContain(BOOK_ID);
  });

  it('keeps the solid danger button for the confirming step', async () => {
    const { host } = mount(TrashPage);
    await settle();

    const [emptyAll, deleteRow] = [...host.querySelectorAll<HTMLButtonElement>('.button.danger-quiet')];
    expect(emptyAll?.textContent?.trim()).toBe('Empty trash');
    expect(host.querySelector('.button.danger')).toBeNull();

    deleteRow?.click();
    await settle();

    expect(document.querySelector('.button.danger')?.textContent?.trim()).toBe('Delete permanently');
  });

  it('says which folder a restored book went back to', async () => {
    const { host } = mount(TrashPage);
    await settle();
    mocks.listTrashedBooks.mockResolvedValue({ books: [], complete: true });

    button(host, 'Restore')?.click();
    await settle();

    expect(mocks.restoreTrashedBook).toHaveBeenCalledWith(BOOK_ID);
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Restored “River” to fiction/quiet.');
  });

  it('names the folder the shelf lists the book in, not the one it was trashed from', async () => {
    mocks.shelfAfterRestore = [shelfBook([])];
    const { host } = mount(TrashPage);
    await settle();

    button(host, 'Restore')?.click();
    await settle();

    expect(host.querySelector('[role="status"]')?.textContent).toBe('Restored “River” to the top level.');
  });

  it('names no folder when the restored book is not in the refreshed list', async () => {
    mocks.shelfAfterRestore = [];
    const { host } = mount(TrashPage);
    await settle();

    button(host, 'Restore')?.click();
    await settle();

    expect(host.querySelector('[role="status"]')?.textContent).toBe('Restored “River”.');
  });
});
