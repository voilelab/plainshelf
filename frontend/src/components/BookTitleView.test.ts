// @vitest-environment jsdom
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '@/types/book';
import BookTitleView from './BookTitleView.vue';
import { mount } from '#testing/mount';

vi.mock('@/platform/runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/runtime')>()),
  isMobileRuntime: () => true
}));


function book(overrides: Partial<Book> = {}): Book {
  return { id: 'book-1', title: 'One', authors: [], tags: [], folders: [], ...overrides };
}

function mountTitles(books: Book[]): HTMLElement {
  return mount(BookTitleView, { props: { books } }).host;
}

describe('BookTitleView row activation', () => {
  it('renders each row as a button, so it is focusable and keyboard-operable', () => {
    const row = mountTitles([book({ title: 'Solaris' })]).querySelector('.book-title-row');

    expect(row?.tagName).toBe('BUTTON');
    expect(row?.getAttribute('type')).toBe('button');
    expect(row?.hasAttribute('disabled')).toBe(false);
  });
});

describe('BookTitleView context menu', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
  });

  async function chooseFromMenu(label: string, props: Record<string, unknown> = {}) {
    const listeners = {
      onActivate: vi.fn(),
      onRead: vi.fn(),
      onOpenBookFolder: vi.fn(),
      onDownload: vi.fn(),
      onEdit: vi.fn(),
      onDelete: vi.fn(),
      onBatchMove: vi.fn(),
      onBatchDelete: vi.fn()
    };
    const { host } = mount(BookTitleView, {
      props: { books: [book(), book({ id: 'book-2' })], canOpenBookFolder: true, selectable: true, ...props, ...listeners }
    });
    host.querySelector('.book-title-row')
      ?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await nextTick();
    await nextTick();
    await nextTick();
    expect(listeners.onActivate).not.toHaveBeenCalled();
    const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
      .find((candidate) => candidate.textContent?.trim() === label);
    expect(item, label).toBeDefined();
    item?.click();
    await nextTick();
    return Object.fromEntries(Object.entries(listeners)
      .filter(([, listener]) => listener.mock.calls.length > 0)
      .map(([name, listener]) => [name, listener.mock.calls]));
  }

  it.each([
    ['Read', 'onRead'],
    ['Open Book Folder', 'onOpenBookFolder'],
    ['Download', 'onDownload'],
    ['Edit', 'onEdit'],
    ['Delete', 'onDelete']
  ])('%s emits only its own event for the clicked book', async (label, listener) => {
    expect(await chooseFromMenu(label)).toEqual({ [listener]: [['book-1']] });
  });

  it('opens the detail page as a plain activation', async () => {
    expect(await chooseFromMenu('Open Detail')).toEqual({
      onActivate: [[{ id: 'book-1', metaKey: false, ctrlKey: false, shiftKey: false }]]
    });
  });

  it.each([
    ['Move', 'onBatchMove'],
    ['Move to trash', 'onBatchDelete']
  ])('%s acts on the whole selection', async (label, listener) => {
    const selectedIds = new Set(['book-1', 'book-2']);
    expect(await chooseFromMenu(label, { selectedIds })).toEqual({ [listener]: [[]] });
  });

  it.each(['metaKey', 'ctrlKey', 'shiftKey'])('keeps %s on a left click', (modifier) => {
    const onActivate = vi.fn();
    const { host } = mount(BookTitleView, { props: { books: [book()], selectable: true, onActivate } });
    host.querySelector('.book-title-row')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true, [modifier]: true }));

    expect(onActivate).toHaveBeenCalledExactlyOnceWith({
      id: 'book-1', metaKey: false, ctrlKey: false, shiftKey: false, [modifier]: true
    });
  });
});
