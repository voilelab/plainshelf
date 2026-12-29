// @vitest-environment jsdom
import { nextTick, type Component } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '@/types/book';
import BookCardView from './BookCardView.vue';
import BookListView from './BookListView.vue';
import BookTitleView from './BookTitleView.vue';
import { mount } from '#testing/mount';

const books: Book[] = ['book-1', 'book-2', 'book-3'].map((id) => ({
  id, title: id, authors: [], tags: [], folders: []
}));

const VIEWS: Array<[string, Component, string]> = [
  ['card', BookCardView, '.book-card-view'],
  ['list', BookListView, '.book-list-row'],
  ['title', BookTitleView, '.book-title-row']
];

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

async function rightClickFirst(view: Component, row: string, props: Record<string, unknown> = {}): Promise<string[]> {
  const { host } = mount(view, { props: { books, selectable: true, ...props } });
  host.querySelector(row)?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  await nextTick();
  await nextTick();
  await nextTick();
  return [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim() ?? '');
}

describe.each(VIEWS)('book context menu in the %s view', (_name, view, row) => {
  it('lists every action in order', async () => {
    expect(await rightClickFirst(view, row, { canOpenBookFolder: true }))
      .toEqual(['Read', 'Open Detail', 'Open Book Folder', 'Download', 'Edit', 'Delete']);
  });

  it('omits the folder action when folders cannot be opened', async () => {
    expect(await rightClickFirst(view, row)).toEqual(['Read', 'Open Detail', 'Download', 'Edit', 'Delete']);
  });

  it('omits editing actions on a read-only shelf', async () => {
    expect(await rightClickFirst(view, row, { readOnly: true })).toEqual(['Read', 'Open Detail', 'Download']);
  });

  it('omits reading for a book that can only be downloaded', async () => {
    expect(await rightClickFirst(view, row, { books: [{ ...books[0], format: 'file' }] }))
      .toEqual(['Open Detail', 'Download', 'Edit', 'Delete']);
  });

  it('offers batch actions on a book inside a multi-selection', async () => {
    expect(await rightClickFirst(view, row, { selectedIds: new Set(['book-1', 'book-2']) }))
      .toEqual(['Move', 'Move to trash']);
  });

  it('offers single-book actions on a book outside the selection', async () => {
    expect(await rightClickFirst(view, row, { selectedIds: new Set(['book-2', 'book-3']) })).toContain('Read');
  });
});

describe.each(VIEWS)('mobile selection in the %s view', (_name, view, row) => {
  it('leaves long press to selection', async () => {
    expect(await rightClickFirst(view, row, { mobileSelection: true })).toEqual([]);
  });

  it('opens the menu on a shelf without multi-select', async () => {
    expect(await rightClickFirst(view, row, { mobileSelection: true, selectable: false }))
      .toEqual(['Read', 'Open Detail', 'Download', 'Edit', 'Delete']);
  });
});
