// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, type App, type Component } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import SeriesDetailPage from './SeriesDetailPage.vue';
import SeriesListPage from './SeriesListPage.vue';
import { useBookStore } from '@/composables/useBookStore';
import { setLocale } from '@/i18n';
import type { Book } from '@/types/book';

const writesEnabled = vi.hoisted(() => ({ value: true }));
const startSetSeries = vi.hoisted(() => vi.fn());

vi.mock('@/composables/useWriteAccess', () => ({
  useWriteAccess: () => ({ writesEnabled: ref(writesEnabled.value) })
}));
vi.mock('@/composables/useBookBatchOperations', () => ({
  useBookBatchOperations: () => ({ running: ref(false), startSetSeries })
}));

function book(title: string, series?: Book['series']): Book {
  return { id: title, title, authors: [], tags: [], folders: [], series };
}

let mounted: { app: App; host: HTMLElement } | null = null;
let activeRouter: ReturnType<typeof createRouter> | null = null;

async function mountAt(path: string, books: Book[], loaded = true): Promise<HTMLElement> {
  setLocale('en');
  useBookStore().books.value = books;
  useBookStore().loaded.value = loaded;
  const stub = defineComponent({ render: () => null });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/series', name: 'series-list', component: SeriesListPage as Component },
      { path: '/series/:name', name: 'series-detail', component: SeriesDetailPage as Component, props: true },
      { path: '/books', name: 'library', component: stub },
      { path: '/:rest(.*)*', component: stub }
    ]
  });
  await router.push(path);
  await router.isReady();
  activeRouter = router;

  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp({ setup: () => () => h(RouterView) });
  app.use(router);
  app.mount(host);
  mounted = { app, host };
  await nextTick();
  return host;
}

afterEach(() => {
  mounted?.app.unmount();
  mounted?.host.remove();
  mounted = null;
  useBookStore().books.value = [];
  useBookStore().loaded.value = false;
  writesEnabled.value = true;
  startSetSeries.mockReset();
});

const SHELF = [
  book('Vol 2', { name: 'Saga', index: 2 }),
  book('Side Story', { name: 'Saga', index: 1.5 }),
  book('Vol 1', { name: 'Saga', index: 1 }),
  book('Atlas', { name: 'Atlas', index: 1 }),
  book('Loose')
];

describe('SeriesListPage', () => {
  it('lists each series with its book count, linking to its page', async () => {
    const host = await mountAt('/series', SHELF);

    const rows = Array.from(host.querySelectorAll<HTMLAnchorElement>('.series-card'));
    expect(
      rows.map((row) => `${row.querySelector('.series-name')?.textContent}|${row.querySelector('.series-books')?.textContent}`)
    ).toEqual(['Atlas|1 book', 'Saga|3 books']);
    expect(rows.map((row) => row.getAttribute('href'))).toEqual(['/series/Atlas', '/series/Saga']);
  });

  it('shows a cover on every series card', async () => {
    const host = await mountAt('/series', SHELF);

    const covers = Array.from(host.querySelectorAll('.series-card .series-cover'));
    expect(covers).toHaveLength(2);
  });

  it('prints the series name on the jacket when no volume has a cover', async () => {
    const host = await mountAt('/series', SHELF);

    const jacket = host.querySelector('.series-card[href="/series/Saga"] .book-jacket');
    expect(jacket?.querySelector('.book-jacket-title')?.textContent).toBe('Saga');
    expect(jacket?.querySelector('.book-jacket-volume')).toBeNull();
    expect(jacket?.textContent).not.toContain('Vol 1');
  });

  it('shows the first cover any volume has', async () => {
    const covered = { ...book('Vol 3', { name: 'Saga', index: 3 }), cover_url: '/covers/vol-3.jpg' };
    const host = await mountAt('/series', [...SHELF, covered]);

    const card = host.querySelector('.series-card[href="/series/Saga"]');
    expect(card?.querySelector('img')?.getAttribute('src')).toContain('/covers/vol-3.jpg');
    expect(card?.querySelector('.book-jacket')).toBeNull();
  });

  it('exposes a long series name once, in full', async () => {
    const name = 'A very long series name '.repeat(10).trim();
    const host = await mountAt('/series', [book('Vol 1', { name, index: 1 })]);

    const label = host.querySelector('.series-name');
    expect(label?.textContent).toBe(name);
    expect(label?.getAttribute('title')).toBe(name);
    expect(host.querySelector('.series-cover')?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('explains how to start a series on a shelf without one', async () => {
    const host = await mountAt('/series', [book('Loose')]);

    expect(host.querySelector('.series-card')).toBeNull();
    expect(host.querySelector('.empty-state-title')?.textContent).toBe('No series yet');
    expect(host.querySelector('.empty-state-description')?.textContent).toContain('set a series name and number');
    expect(host.querySelector('.empty-state-actions a')?.getAttribute('href')).toBe('/books');
  });

  it('shows no empty state when the shelf has a series', async () => {
    const host = await mountAt('/series', SHELF);

    expect(host.querySelector('.empty-state')).toBeNull();
  });
});

describe('SeriesDetailPage', () => {
  it('lists the series books in number order', async () => {
    const host = await mountAt('/series/Saga', SHELF);

    expect(host.querySelector('.bookshelf-title')?.textContent?.trim()).toBe('Saga');
    const text = host.querySelector('.bookshelf-content')?.textContent ?? '';
    const order = ['Vol 1', 'Side Story', 'Vol 2'].map((title) => text.indexOf(title));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).not.toContain('Atlas');
    expect(text).not.toContain('Loose');
  });

  it('shows an empty state for a series no book belongs to', async () => {
    const host = await mountAt('/series/Nothing', SHELF);

    expect(host.querySelector('.empty-state')?.textContent).toContain('No book on this shelf belongs to this series.');
  });

  it('keeps the page in the address and shows loading until the shelf has loaded', async () => {
    const host = await mountAt('/series/Saga?page=3', [], false);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(activeRouter?.currentRoute.value.query.page).toBe('3');
    expect(host.querySelector('.empty-state')).toBeNull();
    expect(host.querySelector('.loading')).not.toBeNull();

    useBookStore().books.value = Array.from({ length: 120 }, (_, i) => book(`Vol ${i}`, { name: 'Saga', index: i }));
    useBookStore().loaded.value = true;
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(activeRouter?.currentRoute.value.query.page).toBe('3');
    expect(host.querySelector('.loading')).toBeNull();
  });
});

describe('SeriesDetailPage order editing', () => {
  function rowTitles(host: HTMLElement): string[] {
    return Array.from(host.querySelectorAll('.series-order-title')).map((node) => node.textContent ?? '');
  }

  function click(host: HTMLElement, selector: string): void {
    host.querySelector<HTMLElement>(selector)?.click();
  }

  async function openEditor(): Promise<HTMLElement> {
    const host = await mountAt('/series/Saga', SHELF);
    click(host, '[data-testid="series-order-edit"]');
    await nextTick();
    return host;
  }

  it('hides the edit button on a read-only shelf', async () => {
    writesEnabled.value = false;
    const host = await mountAt('/series/Saga', SHELF);

    expect(host.querySelector('[data-testid="series-order-edit"]')).toBeNull();
  });

  it('disables the edit button for a series larger than one batch', async () => {
    const big = Array.from({ length: 201 }, (_, i) => book(`Vol ${i}`, { name: 'Saga', index: i }));
    const host = await mountAt('/series/Saga', big);

    expect(host.querySelector<HTMLButtonElement>('[data-testid="series-order-edit"]')?.disabled).toBe(true);
  });

  it('lists every book with its renumbered index and keeps Save disabled until the order changes', async () => {
    const host = await openEditor();

    expect(rowTitles(host)).toEqual(['Vol 1', 'Side Story', 'Vol 2']);
    expect(Array.from(host.querySelectorAll('.series-order-index')).map((node) => node.textContent)).toEqual(['1', '2', '3']);
    expect(host.querySelector<HTMLButtonElement>('[data-testid="series-order-save"]')?.disabled).toBe(true);
  });

  it('saves the draft order as one set_series batch from the lowest index', async () => {
    const host = await openEditor();
    click(host, '.series-order-row[data-book-id="Vol 2"] [data-move="up"]');
    await nextTick();
    host.querySelector('.series-order-row[data-book-id="Vol 1"]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }));
    await nextTick();

    expect(rowTitles(host)).toEqual(['Vol 2', 'Vol 1', 'Side Story']);
    click(host, '[data-testid="series-order-save"]');
    await nextTick();

    expect(startSetSeries).toHaveBeenCalledWith(
      ['Vol 2', 'Vol 1', 'Side Story'],
      { name: 'Saga', startIndex: 1 },
      { 'Vol 1': 'Vol 1', 'Side Story': 'Side Story', 'Vol 2': 'Vol 2' }
    );
    expect(host.querySelector('[data-testid="series-order-list"]')).toBeNull();
  });

  it('discards the draft on cancel', async () => {
    const host = await openEditor();
    click(host, '.series-order-row[data-book-id="Vol 2"] [data-move="up"]');
    await nextTick();
    click(host, '[data-testid="series-order-cancel"]');
    await nextTick();

    expect(startSetSeries).not.toHaveBeenCalled();
    click(host, '[data-testid="series-order-edit"]');
    await nextTick();
    expect(rowTitles(host)).toEqual(['Vol 1', 'Side Story', 'Vol 2']);
  });
});
