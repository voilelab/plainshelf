// @vitest-environment jsdom
import { computed, defineComponent, h, nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '@/types/book';
import BookTitleView from '@/components/BookTitleView.vue';
import { handleBack } from '@/composables/useBackHandler';
import { mount } from '#testing/mount';
import { useLibrarySelection } from './useLibrarySelection';

const books: Book[] = ['book-1', 'book-2'].map((id) => ({ id, title: id, authors: [], tags: [], folders: [] }));

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

function mountSelectedLibrary(mobile = false) {
  let library!: ReturnType<typeof useLibrarySelection>;
  const { host } = mount(defineComponent({
    setup() {
      library = useLibrarySelection({
        books: ref(books),
        visibleBookIds: computed(() => books.map((book) => book.id)),
        isMobileEnv: ref(mobile),
        readOnly: ref(false),
        openDetail: vi.fn(),
        reloadBooks: vi.fn()
      });
      return () => h(BookTitleView, {
        books, selectable: true, selectedIds: library.selection.selectedIds.value
      });
    }
  }));
  library.selection.selectAll(books.map((book) => book.id));
  return { row: host.querySelector('.book-title-row')!, selection: library.selection };
}

function pressEscape(): void {
  (document.activeElement ?? document.body)
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
}

describe('useLibrarySelection Escape key', () => {
  it('closes an open book menu before clearing the selection', async () => {
    const { row, selection } = mountSelectedLibrary();
    await nextTick();
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(document.activeElement?.closest('[role="menu"]')).not.toBeNull());

    pressEscape();
    await vi.waitFor(() => expect(document.querySelector('[role="menu"]')).toBeNull());
    expect(selection.selectedIds.value.size).toBe(2);

    pressEscape();
    expect(selection.selectedIds.value.size).toBe(0);
  });
});

describe('useLibrarySelection Android back', () => {
  it('clears the selection first and then leaves back to the page', () => {
    const { selection } = mountSelectedLibrary(true);

    expect(handleBack()).toBe(true);
    expect(selection.selectedIds.value.size).toBe(0);
    expect(handleBack()).toBe(false);
  });
});
