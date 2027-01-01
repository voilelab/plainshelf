// @vitest-environment jsdom
import { defineComponent, h } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Book } from '@/types/book';
import type { RecentReadingItem } from '@/features/dashboard/composables/useDashboardData';

vi.mock('vue-router', () => ({ useRouter: () => ({}) }));

vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({}),
  isWebRuntime: () => true
}));

vi.mock('@/components/BookCoverImg.vue', () => ({
  default: defineComponent({
    props: { bookId: String, coverUrl: String, alt: String },
    setup: () => () => h('img')
  })
}));

import RecentReading from './RecentReading.vue';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';

const RouterLinkStub = defineComponent({
  props: { to: { type: [String, Object], default: '' }, custom: Boolean },
  setup(props, { slots }) {
    const href = () => (typeof props.to === 'string' ? props.to : (props.to as { path: string }).path);
    return () =>
      props.custom
        ? slots.default?.({ href: href(), navigate: () => {}, isActive: false, isExactActive: false })
        : h('a', { href: href(), 'data-to': JSON.stringify(props.to) }, slots.default?.());
  }
});

function makeBook(overrides: Partial<Book> = {}): Book {
  return { id: 'b1', title: 'Book', authors: [], tags: [], folders: [], ...overrides } as Book;
}

function makeItem(overrides: Partial<RecentReadingItem> = {}): RecentReadingItem {
  return { book: makeBook(), percent: null, lastReadAt: null, ...overrides };
}

function mountRecent(props: { items: RecentReadingItem[] }) {
  return mount(RecentReading, { props, components: { RouterLink: RouterLinkStub } });
}

beforeEach(() => setLocale('en'));

describe('RecentReading', () => {
  it('leaves out unknown authors, progress and time instead of showing 0%', () => {
    const { host } = mountRecent({ items: [makeItem()] });

    expect(host.querySelector('.recent-reading-authors')).toBeNull();
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    expect(host.querySelector('.recent-reading-time')).toBeNull();
    expect(host.textContent).not.toContain('%');
  });

  it('keeps finished books and the given order', () => {
    const { host } = mountRecent({
      items: [
        makeItem({ book: makeBook({ id: 'done', title: 'Done' }), percent: 100 }),
        makeItem({ book: makeBook({ id: 'next', title: 'Next' }), percent: 5 })
      ]
    });

    expect([...host.querySelectorAll('.recent-reading-book-title')].map((el) => el.textContent)).toEqual(['Done', 'Next']);
  });
});
