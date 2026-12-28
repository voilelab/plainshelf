// @vitest-environment jsdom
import { createApp, h, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SourceMeta } from '@/types/source';

vi.mock('reka-ui', async () => {
  const { defineComponent, h: render } = await import('vue');
  const pass = defineComponent({ setup: (_, { slots }) => () => render('div', slots.default?.()) });
  return {
    DropdownMenuRoot: pass, DropdownMenuTrigger: pass, DropdownMenuPortal: pass, DropdownMenuContent: pass,
    DropdownMenuItem: defineComponent({
      emits: ['select'],
      setup: (_, { slots, emit }) => () => render('button', { class: 'item', onClick: () => emit('select') }, slots.default?.())
    })
  };
});
vi.mock('@/composables/useShelfCapabilities', () => ({ useShelfCapabilities: () => ({ download: { value: false } }) }));

const { setLocale } = await import('@/i18n');
const { default: BookDownloadMenu } = await import('./BookDownloadMenu.vue');

let app: App | null = null;
const onDownloadCurrent = vi.fn();
const onDownloadSource = vi.fn();
const onDownloadPackage = vi.fn();

function mount(sources: SourceMeta[]): HTMLElement {
  const host = document.createElement('div');
  app = createApp({
    render: () => h(BookDownloadMenu, {
      sources, currentSourceId: 'md', downloading: false, onDownloadCurrent, onDownloadSource, onDownloadPackage
    })
  });
  app.mount(host);
  return host;
}

function source(id: string, format: SourceMeta['format'], day: number): SourceMeta {
  return { id, format, created_at: `2026-01-0${day}T00:00:00Z`, comment: '', md5_hash: '' };
}

beforeEach(() => {
  vi.clearAllMocks();
  setLocale('en');
});
afterEach(() => app?.unmount());

describe('BookDownloadMenu', () => {
  it.each([
    ['one source', [source('md', 'md', 1)], 'Current version: MD'],
    ['no listed source', [], 'Current version']
  ])('offers the current version and the whole book with %s', (_name, sources, current) => {
    const items = [...mount(sources).querySelectorAll<HTMLButtonElement>('.item')];
    expect(items.map((item) => item.textContent?.trim())).toEqual([current, 'Whole book (all files)']);
    items[1].click();
    expect(onDownloadPackage).toHaveBeenCalledOnce();
    items[0].click();
    expect(onDownloadSource.mock.calls).toEqual(sources.map(({ id }) => [id]));
    expect(onDownloadCurrent).toHaveBeenCalledTimes(sources.length === 0 ? 1 : 0);
  });

  it('lists the current version, the original, then the others', () => {
    const host = mount([source('epub', 'epub', 1), source('txt', 'txt', 2), source('md', 'md', 3)]);
    const items = [...host.querySelectorAll<HTMLButtonElement>('.item')];
    expect(items.map((item) => item.textContent?.trim()))
      .toEqual(['Current version: MD', 'Original file: EPUB', expect.stringMatching(/^TXT · /), 'Whole book (all files)']);
    items[1].click();
    expect(onDownloadSource).toHaveBeenCalledWith('epub');
  });
});
