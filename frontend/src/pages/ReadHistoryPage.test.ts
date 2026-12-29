// @vitest-environment jsdom
import { nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../../testing/mount';

const mocks = vi.hoisted(() => ({
  listReadHistoryBooks: vi.fn(),
  clearReadHistory: vi.fn()
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/read-history', query: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}));
vi.mock('@/providers', () => ({ getBookshelfProvider: () => mocks }));
vi.mock('@/composables/useBookCollectionActions', () => ({
  useBookCollectionActions: () => ({
    canOpenBookFolder: ref(false),
    actionError: ref(''),
    deleteTarget: ref(null),
    deleting: ref(false),
    readOnly: ref(false)
  })
}));
vi.mock('@/features/library/components/MetaEditorModal.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/DeleteModal.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/BookCollectionPage.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      props: ['books', 'loading', 'error'],
      setup: (props, { slots }) => () =>
        props.loading
          ? h('p', 'loading')
          : h('div', [
              h('output', props.books.map((book: { id: string }) => book.id).join(' ')),
              h('strong', props.error),
              slots.toolbar?.()
            ])
    })
  };
});

import ReadHistoryPage from './ReadHistoryPage.vue';

const books = (...ids: string[]) => ids.map((id) => ({ id, title: id }));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('ReadHistoryPage when the window regains focus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listReadHistoryBooks.mockResolvedValue(books('old'));
    mocks.clearReadHistory.mockResolvedValue(undefined);
  });

  async function openPage() {
    const page = mount(ReadHistoryPage);
    await settle();
    return { ...page, shown: () => page.host.querySelector('output')?.textContent };
  }

  it('lists the newly read book without a loading state', async () => {
    const { shown } = await openPage();
    let finish!: (listed: ReturnType<typeof books>) => void;
    mocks.listReadHistoryBooks.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    window.dispatchEvent(new Event('focus'));
    await nextTick();
    expect(shown()).toBe('old');

    finish(books('new', 'old'));
    await settle();
    expect(shown()).toBe('new old');
  });

  it('keeps the list when the refresh fails', async () => {
    const { host, shown } = await openPage();
    mocks.listReadHistoryBooks.mockRejectedValue(new Error('offline'));
    window.dispatchEvent(new Event('focus'));
    await settle();

    expect(shown()).toBe('old');
    expect(host.querySelector('strong')?.textContent).toBe('');
  });

  it('does not bring back a list cleared during the refresh', async () => {
    const { host, shown } = await openPage();
    let finish!: (listed: ReturnType<typeof books>) => void;
    mocks.listReadHistoryBooks.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    window.dispatchEvent(new Event('focus'));
    host.querySelector('button')?.click();
    await settle();
    finish(books('old'));
    await settle();

    expect(shown()).toBe('');
  });
});
