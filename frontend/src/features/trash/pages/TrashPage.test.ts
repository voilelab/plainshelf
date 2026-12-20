// @vitest-environment jsdom
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrashedBook } from '@/types/book';
import { mount } from '#testing/mount';

const BOOK_ID = '0f3c2b8e-5d1a-4c7e-9b2f-6a8d4e1c7f90';

const mocks = vi.hoisted(() => ({
  listTrashedBooks: vi.fn(),
  restoreTrashedBook: vi.fn(async () => {})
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
vi.mock('@/composables/useBookStore', () => ({ useBookStore: () => ({ fetchBooks: async () => {} }) }));
vi.mock('@/composables/useFolderStore', () => ({ useFolderStore: () => ({ fetchFolders: async () => {} }) }));

const TrashPage = (await import('./TrashPage.vue')).default;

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

  it('says which folder a restored book went back to', async () => {
    const { host } = mount(TrashPage);
    await settle();
    mocks.listTrashedBooks.mockResolvedValue({ books: [], complete: true });

    button(host, 'Restore')?.click();
    await settle();

    expect(mocks.restoreTrashedBook).toHaveBeenCalledWith(BOOK_ID);
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Restored “River” to fiction/quiet.');
  });

  it('says a book without a folder went back to the top level', async () => {
    mocks.listTrashedBooks.mockResolvedValue({ books: [trashed({ original_folder: [] })], complete: true });
    const { host } = mount(TrashPage);
    await settle();

    button(host, 'Restore')?.click();
    await settle();

    expect(host.querySelector('[role="status"]')?.textContent).toBe('Restored “River” to the top level.');
  });
});
