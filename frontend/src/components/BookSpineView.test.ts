// @vitest-environment jsdom
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '@/types/book';
import { mount } from '#testing/mount';
import BookSpineView from './BookSpineView.vue';

const { listBooks } = vi.hoisted(() => ({ listBooks: vi.fn() }));
vi.mock('@/providers', () => ({ getBookshelfProvider: () => ({ listBooks }) }));

function book(overrides: Partial<Book> = {}): Book {
  return { id: 'book-1', title: 'One', authors: [], tags: [], folders: [], ...overrides };
}

function mountSpines(books: Book[], props: Record<string, unknown> = {}): HTMLElement {
  return mount(BookSpineView, { props: { books, ...props } }).host;
}

beforeEach(() => {
  listBooks.mockReset().mockResolvedValue({ items: [] });
});

describe('BookSpineView', () => {
  it('keeps the volume apart from the title and the full title reachable', () => {
    const spine = mountSpines([book({ title: '關於我轉生變成史萊姆這檔事 13.67', char_count: 1 })])
      .querySelector('.book-spine');

    expect(spine?.querySelector('.book-spine-title')?.textContent).toBe('關於我轉生變成史萊姆這檔事');
    expect(spine?.querySelector('.book-spine-volume')?.textContent).toBe('13.67');
    expect(spine?.getAttribute('title')).toBe('關於我轉生變成史萊姆這檔事 13.67');
  });

  it('takes the thickness from the loaded counts, and a default without one', async () => {
    listBooks.mockResolvedValue({ items: [book({ char_count: 731_000 }), book({ id: 'comic' })] });
    const host = mountSpines([book(), book({ id: 'comic' })]);
    const thickness = () => [...host.querySelectorAll('.book-spine')].map((spine) => spine.classList[1]);

    expect(thickness()).toEqual(['is-unknown', 'is-unknown']);
    await vi.waitFor(() => expect(thickness()).toEqual(['is-massive', 'is-unknown']));
    expect(listBooks).toHaveBeenCalledOnce();
  });

  it('still shows every book when the counts cannot be loaded', async () => {
    listBooks.mockRejectedValue(new Error('offline'));
    const host = mountSpines([book()]);
    await vi.waitFor(() => expect(listBooks).toHaveBeenCalledOnce());
    await nextTick();

    expect(host.querySelectorAll('.book-spine.is-unknown')).toHaveLength(1);
  });

  it('toggles from the checkbox and marks the selected spine', () => {
    const onToggleSelection = vi.fn();
    const host = mountSpines([book()], { selectable: true, selectedIds: new Set(['book-1']), onToggleSelection });
    host.querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();

    expect(onToggleSelection).toHaveBeenCalledExactlyOnceWith('book-1');
    expect(host.querySelector('.book-spine')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('selects on a long press without opening the book', () => {
    vi.useFakeTimers();
    try {
      const onLongPress = vi.fn();
      const onActivate = vi.fn();
      const spine = mountSpines([book()], { selectable: true, mobileSelection: true, onLongPress, onActivate })
        .querySelector<HTMLElement>('.book-spine');
      const press = new MouseEvent('pointerdown', { bubbles: true });
      Object.defineProperty(press, 'pointerType', { value: 'touch' });
      spine?.dispatchEvent(press);
      vi.advanceTimersByTime(500);
      spine?.click();

      expect(onLongPress).toHaveBeenCalledExactlyOnceWith('book-1');
      expect(onActivate).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
