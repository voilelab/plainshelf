// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '@/types/book';

vi.mock('reka-ui', async () => {
  const { defineComponent, h } = await import('vue');
  const passThrough = (name: string) => defineComponent({
    name,
    setup: (_, { slots }) => () => h('div', slots.default?.())
  });
  return {
    ContextMenuRoot: passThrough('ContextMenuRoot'),
    ContextMenuTrigger: passThrough('ContextMenuTrigger'),
    ContextMenuPortal: passThrough('ContextMenuPortal'),
    ContextMenuContent: passThrough('ContextMenuContent'),
    ContextMenuItem: defineComponent({
      name: 'ContextMenuItem',
      emits: ['select'],
      setup: (_, { emit, slots }) => () => h('button', {
        class: 'context-item',
        onClick: () => emit('select')
      }, slots.default?.())
    })
  };
});

vi.mock('@/components/BookCoverImg.vue', () => ({
  default: defineComponent({ name: 'BookCoverImgStub', setup: () => () => h('div') })
}));

vi.mock('@/components/BookSelectionCheckbox.vue', () => ({
  default: defineComponent({ name: 'BookSelectionCheckboxStub', setup: () => () => h('div') })
}));

vi.mock('@/composables/useBookItemInteractions', () => ({
  useBookItemInteractions: ({ onActivate }: { onActivate: (payload: unknown) => void }) => ({
    draggingBookId: { value: null },
    onClick: () => onActivate({ id: 'book-1', metaKey: false, ctrlKey: false, shiftKey: false }),
    onPointerDown: vi.fn(),
    onPointerMove: vi.fn(),
    cancelLongPress: vi.fn(),
    onDragStart: vi.fn(),
    onDragEnd: vi.fn()
  })
}));

import BookCardView from './BookCardView.vue';

vi.mock('@/providers/runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/providers/runtime')>()),
  isMobileRuntime: () => true
}));

const mounted: Array<{ app: App; host: HTMLElement }> = [];
const sampleBook: Book = {
  id: 'book-1',
  title: 'One',
  authors: [],
  tags: [],
  folders: []
};

function mountCard(readOnly = false, books: Book[] = [sampleBook]) {
  const host = document.createElement('div');
  document.body.append(host);
  const edits: string[] = [];
  const activations: unknown[] = [];
  const app = createApp(defineComponent({
    setup: () => () => h(BookCardView, {
      books,
      readOnly,
      onEdit: (id: string) => edits.push(id),
      onActivate: (payload: unknown) => activations.push(payload)
    })
  }));
  app.mount(host);
  mounted.push({ app, host });
  return { host, edits, activations };
}

function editButton(host: HTMLElement): HTMLButtonElement | undefined {
  return [...host.querySelectorAll<HTMLButtonElement>('.context-item')]
    .find((button) => button.textContent?.trim() === 'Edit');
}

afterEach(() => {
  for (const entry of mounted.splice(0)) {
    entry.app.unmount();
    entry.host.remove();
  }
});

describe('BookCardView metadata edit action', () => {
  it('emits edit without activating the card', async () => {
    const { host, edits, activations } = mountCard();
    editButton(host)?.click();
    await nextTick();

    expect(edits).toEqual(['book-1']);
    expect(activations).toEqual([]);
  });

  it('does not render the edit action in read-only mode', () => {
    const { host } = mountCard(true);
    expect(editButton(host)).toBeUndefined();
  });
});

describe('BookCardView download state', () => {
  it('marks each card with the state it carries', () => {
    const { host } = mountCard(false, [
      { ...sampleBook, id: 'a', download_state: 'not_downloaded' },
      { ...sampleBook, id: 'b', download_state: 'downloaded' },
      { ...sampleBook, id: 'c', download_state: 'update_available' }
    ]);

    const states = [...host.querySelectorAll('.book-download-badge')]
      .map((badge) => badge.getAttribute('data-download-state'));
    expect(states).toEqual(['not_downloaded', 'downloaded', 'update_available']);
  });

  it('leaves cards unmarked when the backend has no download concept', () => {
    const { host } = mountCard();
    expect(host.querySelector('.book-download-badge')).toBeNull();
  });
});

describe('BookCardView without a summary', () => {
  it('names the author once and shows no filler text', () => {
    const { host } = mountCard(false, [{ ...sampleBook, authors: ['K. Lee'] }]);

    expect(host.querySelector('.book-card-summary')).toBeNull();
    expect(host.querySelector('.book-card-body')?.textContent?.split('K. Lee')).toHaveLength(2);
  });

  it('keeps the full title reachable when the visible one is clamped', () => {
    const title = '很長的書名'.repeat(12);
    const { host } = mountCard(false, [{ ...sampleBook, title }]);
    expect(host.querySelector('.book-card-title')?.getAttribute('title')).toBe(title);
  });
});

describe('BookCardView series badge', () => {
  it('keeps the volume out of the part that is cut off', () => {
    const { host } = mountCard(false, [{ ...sampleBook, series: { name: 'Saga', index: 1.5 } }]);
    expect(host.querySelector('.book-series-name')?.textContent).toBe('Saga');
    expect(host.querySelector('.book-series-volume')?.textContent).toBe('#1.5');
  });


  it('shows the series and number only on books that have one', () => {
    const { host } = mountCard(false, [
      { ...sampleBook, id: 'a', series: { name: 'Saga', index: 2 } },
      { ...sampleBook, id: 'b', series: { name: ' ', index: 1 } },
      { ...sampleBook, id: 'c' }
    ]);

    const badges = [...host.querySelectorAll('.book-series-badge')].map((badge) => badge.textContent?.trim());
    expect(badges).toEqual(['Saga #2']);
  });
});
