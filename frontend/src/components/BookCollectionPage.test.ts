// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BookCollectionPage from './BookCollectionPage.vue';
import type { Book } from '@/types/book';

const { listBooks } = vi.hoisted(() => ({ listBooks: vi.fn() }));
vi.mock('@/providers', () => ({ getBookshelfProvider: () => ({ listBooks }) }));

function book(id: string, title: string): Book {
  return { id, title } as Book;
}

let active: { app: App; host: HTMLElement } | null = null;

async function mountCollection(props: {
  books: Book[];
  total: number;
  emptyMessage?: string;
}, slots: () => Record<string, () => unknown> = () => ({})): Promise<HTMLElement> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/books', component: defineComponent({ render: () => null }) }]
  });
  await router.push('/books');
  await router.isReady();

  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp(
    defineComponent({
      setup: () => () =>
        h(BookCollectionPage, {
          title: 'All books',
          page: 1,
          pageSize: 10,
          emptyMessage: props.emptyMessage ?? 'No books found.',
          ...props
        }, slots())
    })
  );
  app.use(router);
  app.mount(host);
  active = { app, host };
  await nextTick();
  return host;
}

beforeEach(() => {
  window.localStorage.clear();
  listBooks.mockReset().mockResolvedValue({ items: [] });
});

afterEach(() => {
  active?.app.unmount();
  active?.host.remove();
  active = null;
});

describe('BookCollectionPage pagination row', () => {
  it('shows the empty state with no pager when nothing matched', async () => {
    const host = await mountCollection({
      books: [],
      total: 0,
      emptyMessage: 'No books found for "nothing-matches-this".'
    });

    expect(host.querySelector('.empty-state')?.textContent).toContain(
      'No books found for "nothing-matches-this".'
    );
    expect(host.querySelector('.pagination')).toBeNull();
  });

  it('shows the pager once there is something to page through', async () => {
    const host = await mountCollection({ books: [book('b1', 'Solaris')], total: 1 });

    expect(host.querySelector('.empty-state')).toBeNull();
    expect(host.querySelector('.pagination')).not.toBeNull();
  });
});

describe('BookCollectionPage view mode', () => {
  it.each([
    ['list', 0],
    ['card', 0],
    ['title', 0],
    ['spine', 1]
  ])('restores %s and requests character counts only for spines', async (mode, requests) => {
    window.localStorage.setItem('plainshelf.books.viewMode', mode);
    const host = await mountCollection({ books: [book('b1', 'Solaris')], total: 1 });
    await nextTick();

    expect(host.querySelectorAll('.book-spine')).toHaveLength(mode === 'spine' ? 1 : 0);
    expect(listBooks).toHaveBeenCalledTimes(requests);
  });

  it('swaps the paged spines for an overview that is offered later', async () => {
    window.localStorage.setItem('plainshelf.books.viewMode', 'spine');
    const offered = ref(false);
    const host = await mountCollection({ books: [book('b1', 'Solaris')], total: 1 }, () =>
      offered.value ? { 'spine-overview': () => h('div', { class: 'overview' }) } : ({} as Record<string, () => unknown>)
    );
    await nextTick();
    expect(host.querySelector('.pagination')).not.toBeNull();

    offered.value = true;
    await nextTick();
    expect(host.querySelector('.overview')).not.toBeNull();
    expect(host.querySelector('.book-spine')).toBeNull();
    expect(host.querySelector('.pagination')).toBeNull();
  });
});
