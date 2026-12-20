// @vitest-environment jsdom
import { defineComponent, h } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import type { Book } from '@/types/book';

vi.mock('@/components/BookCoverImg.vue', () => ({
  default: defineComponent({ name: 'BookCoverImgStub', setup: () => () => h('div') })
}));

import BookListView from './BookListView.vue';
import { mount } from '#testing/mount';

vi.mock('@/providers/runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/providers/runtime')>()),
  isMobileRuntime: () => true
}));


function book(overrides: Partial<Book> = {}): Book {
  return { id: 'book-1', title: 'One', authors: [], tags: [], folders: [], ...overrides };
}

function mountList(books: Book[]): HTMLElement {
  return mount(BookListView, { props: { books } }).host;
}

describe('BookListView download state', () => {
  it('marks each row with the state it carries', () => {
    const host = mountList([
      book({ id: 'a', download_state: 'not_downloaded' }),
      book({ id: 'b', download_state: 'downloaded' }),
      book({ id: 'c', download_state: 'update_available' })
    ]);

    const states = [...host.querySelectorAll('.book-download-badge')]
      .map((badge) => badge.getAttribute('data-download-state'));
    expect(states).toEqual(['not_downloaded', 'downloaded', 'update_available']);
  });

  it('leaves rows unmarked when the backend has no download concept', () => {
    expect(mountList([book()]).querySelector('.book-download-badge')).toBeNull();
  });
});

describe('BookListView labels', () => {
  it('names the top level in words rather than a slash', () => {
    const folder = mountList([book()]).querySelector('.book-list-folder')?.textContent?.trim();

    expect(folder).toBe('No folder');
  });

  it('names a book without a date in the active catalog', () => {
    expect(mountList([book()]).querySelector('.book-list-meta')?.textContent).toContain('No date');
  });

  it('gives the selection check a tooltip', () => {
    const host = mount(BookListView, { props: { books: [book()], selectable: true } }).host;

    expect(host.querySelector('.book-selection-checkbox')?.getAttribute('title')).toBe('Select One');
  });
});

describe('BookListView series badge', () => {
  it('shows the series and number only on books that have one', () => {
    const host = mountList([
      book({ id: 'a', series: { name: 'Saga', index: 2 } }),
      book({ id: 'b' })
    ]);

    const badges = [...host.querySelectorAll('.book-series-badge')].map((badge) => badge.textContent?.trim());
    expect(badges).toEqual(['Saga #2']);
  });
});
