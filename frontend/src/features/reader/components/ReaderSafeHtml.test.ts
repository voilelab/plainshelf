// @vitest-environment jsdom
import { createApp, h, nextTick, ref, type App, type VNode } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/reader/components/ReaderAssetImage.vue', () => ({
  default: {
    props: ['bookId', 'sourceId', 'name', 'alt'],
    setup: (props: Record<string, string>) => () =>
      h('img', { 'data-name': props.name, alt: props.alt })
  }
}));

const access = vi.hoisted(() => ({ writes: true, browserStorage: false }));
vi.mock('@/composables/useWriteAccess', async () => {
  const { ref: vueRef } = await import('vue');
  return { useWriteAccess: () => ({ writesEnabled: vueRef(access.writes) }) };
});
vi.mock('@/providers/platformCapabilities', () => ({
  getPlatformCapabilities: () => ({ shelves: { browserStorage: access.browserStorage } })
}));
vi.mock('vue-router', () => ({
  RouterLink: {
    props: ['to'],
    setup: (props: { to: unknown }, { slots }: { slots: { default?: () => VNode[] } }) => () =>
      h('a', { 'data-to': JSON.stringify(props.to) }, slots.default?.())
  }
}));

import ReaderSafeHtml from './ReaderSafeHtml.vue';
import { renderMarkdownBlocks, type ReaderMarkdownAsset } from '@/utils/renderMarkdownBlocks';

interface Mounted {
  app: App;
  host: HTMLElement;
  setBlock: (source: string) => Promise<void>;
}

let mounted: Mounted | null = null;

function block(source: string): { html: string; images: ReaderMarkdownAsset[] } {
  const [first] = renderMarkdownBlocks(source);
  return first ?? { html: '', images: [] };
}

async function mount(source: string): Promise<Mounted> {
  const current = ref(block(source));
  const host = document.createElement('div');
  document.body.append(host);

  const app = createApp({
    setup: () => () =>
      h(ReaderSafeHtml, {
        html: current.value.html,
        images: current.value.images,
        bookId: 'book-1',
        sourceId: 'source-1'
      })
  });
  app.mount(host);
  await nextTick();
  await nextTick();

  mounted = {
    app,
    host,
    setBlock: async (next: string) => {
      current.value = block(next);
      await nextTick();
      await nextTick();
    }
  };
  return mounted;
}

afterEach(() => {
  mounted?.app.unmount();
  mounted?.host.remove();
  mounted = null;
  access.writes = true;
  access.browserStorage = false;
});

describe('ReaderSafeHtml', () => {
  it('sanitizes with the reader profile inside the content element', async () => {
    const { host } = await mount('## Heading\n\n<script>alert(1)</script>\n\nText');
    const content = host.querySelector('.reader-safe-html > .reader-safe-html-content');

    expect(content).not.toBeNull();
    expect(content?.querySelector('h3')?.className).toBe('reader-md-h2');
    expect(host.querySelector('script')).toBeNull();
    expect(host.innerHTML).not.toContain('alert(1)');
  });

  it('mounts an illustration into its slot and drops the locator title', async () => {
    const { host } = await mount('Before\n\n![A map](assets/map.png)\n\nAfter');
    const slot = host.querySelector('span.reader-asset-slot');

    expect(slot).not.toBeNull();
    expect(slot?.hasAttribute('title')).toBe(false);
    expect(slot?.querySelector('img')?.getAttribute('data-name')).toBe('map.png');
    expect(slot?.querySelector('img')?.getAttribute('alt')).toBe('A map');
  });

  it('marks a slot with its illustration source span', async () => {
    const source = 'Before\n\n![A map](assets/map.png)\n\nAfter';
    const { host } = await mount(source);
    const slot = host.querySelector<HTMLElement>('span.reader-asset-slot');

    expect(slot?.dataset.readingStart).toBe(String(source.indexOf('![A map]')));
    expect(slot?.dataset.readingEnd).toBe(String(source.indexOf('After')));
  });

  it('shows an external image as a placeholder that requests nothing', async () => {
    const { host } = await mount('Before\n\n![A lake](https://a.test/lake.png)\n\n![](https://a.test/b.png)');
    const placeholders = [...host.querySelectorAll('.reader-external-image')];

    expect(placeholders.map((item) => item.querySelector('strong')?.textContent)).toEqual(['A lake', undefined]);
    expect(placeholders[1].textContent).toContain('has not been downloaded');
    expect(host.querySelector('img')).toBeNull();
    expect(host.innerHTML).not.toContain('a.test');
    expect(placeholders[0].querySelector('a')?.dataset.to).toBe(
      JSON.stringify({ name: 'book-sources-edit', params: { bookId: 'book-1' } })
    );
  });

  it.each([
    ['a read-only shelf', { writes: false }],
    ['the browser demo', { browserStorage: true }]
  ])('offers no download on %s', async (_name, state) => {
    Object.assign(access, state);
    const { host } = await mount('![A lake](https://a.test/lake.png)');
    expect(host.querySelector('.reader-external-image')?.textContent).toContain('A lake');
    expect(host.querySelector('a')).toBeNull();
  });

  it('re-resolves its slots when the block changes', async () => {
    const { host, setBlock } = await mount('![A map](assets/map.png)');
    expect(host.querySelectorAll('img')).toHaveLength(1);

    await setBlock('No illustration here.');
    expect(host.querySelectorAll('img')).toHaveLength(0);

    await setBlock('![Cover](assets/cover.jpg)');
    const images = host.querySelectorAll('img');
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute('data-name')).toBe('cover.jpg');
  });

  it('marks only paragraphs the source already indents', async () => {
    const { host } = await mount('　　已縮排\n\n未縮排\n\n<p>&emsp;&emsp;HTML 縮排</p>\n\n<p>\n  HTML 換行</p>');

    const marked = [...host.querySelectorAll('p')].map((p) =>
      p.classList.contains('reader-paragraph--source-indented')
    );
    expect(marked).toEqual([true, false, true, false]);
  });
});
