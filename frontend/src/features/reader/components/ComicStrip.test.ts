// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick, reactive } from 'vue';
import { mount } from '#testing/mount';
import ComicReaderView from './ComicReaderView.vue';

const { getSourceAsset } = vi.hoisted(() => ({ getSourceAsset: vi.fn() }));
vi.mock('@/providers', () => ({ getBookshelfProvider: () => ({ getSourceAsset }) }));

const WIDTH = 400;
const HEIGHT = 600;
let resizes: (() => void)[] = [];

beforeEach(() => {
  window.localStorage.clear();
  resizes = [];
  vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { resizes.push(callback); } observe() {} disconnect() {} });
  getSourceAsset.mockReset().mockResolvedValue(new Blob(['image']));
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:comic'), revokeObjectURL: vi.fn() });
});

async function settle() { await Promise.resolve(); await Promise.resolve(); await nextTick(); await nextTick(); }

async function setup({ index = 0, count = 200, missing = [] as number[], withEnd = false, immersive = false } = {}) {
  const state = reactive({ index });
  const pages = Array.from({ length: count }, (_, page) => ({ name: `${page}.png`, missing: missing.includes(page) }));
  const reach = vi.fn((page: number) => { state.index = page; });
  const { host } = mount(ComicReaderView, { props: () => ({
    bookId: 'strip', sourceId: 'pages', title: 'Strip', pages, index: state.index, immersive,
    direction: 'ttb', percent: 1, loading: false, error: '', saveError: '', showBackNavigation: true, onReach: reach
  }), slots: withEnd ? { end: () => h('button', { class: 'end-card' }, 'Continue') } : undefined });
  const strip = host.querySelector<HTMLElement>('.comic-strip')!;
  const box = { clientWidth: WIDTH, clientHeight: HEIGHT };
  for (const key of Object.keys(box) as (keyof typeof box)[]) Object.defineProperty(strip, key, { configurable: true, get: () => box[key] });
  let top = 0;
  const total = () => parseFloat(host.querySelector<HTMLElement>('.comic-strip-pages')!.style.height);
  Object.defineProperty(strip, 'scrollTop', {
    configurable: true, get: () => top,
    set: (value: number) => { top = Math.max(0, Math.min(value, total() - box.clientHeight)); }
  });
  resizes.forEach((resize) => resize());
  await settle();
  const page = (at: number) => host.querySelector<HTMLElement>(`[data-page-index="${at}"]`);
  return {
    host, strip, state, reach, box, page,
    pageTop: (at: number) => parseFloat(page(at)!.style.top),
    pageHeight: (at: number) => parseFloat(page(at)!.style.height),
    mounted: () => [...host.querySelectorAll<HTMLElement>('.comic-strip-page')].map((el) => Number(el.dataset.pageIndex)),
    async load(at: number, width = 100, height = 200) {
      const img = page(at)!.querySelector('img')!;
      Object.defineProperties(img, { naturalWidth: { value: width }, naturalHeight: { value: height } });
      img.dispatchEvent(new Event('load'));
      await settle();
    },
    async scrollTo(value: number) {
      strip.scrollTop = value;
      strip.dispatchEvent(new Event('scroll'));
      await settle();
    }
  };
}

describe('ComicStrip', () => {
  it('stacks equally wide pages without gaps and hides the paged-only controls', async () => {
    const { host, pageTop, pageHeight, load } = await setup();
    await load(0);
    await load(1, 100, 350);
    expect(host.querySelector<HTMLElement>('.comic-strip-pages')!.style.width).toBe('400px');
    expect([pageTop(0), pageTop(1), pageTop(2)]).toEqual([0, 800, 2200]);
    expect(pageHeight(1)).toBe(1400);
    expect(host.querySelector('.comic-fit')).toBeNull();
    expect(host.querySelector('.comic-spread-options')).toBeNull();
    expect(host.querySelector('.comic-page-image')).toBeNull();
  });

  it('loads only the pages near the screen while scrolling a long book', async () => {
    const { mounted, load, scrollTo } = await setup();
    await load(0);
    expect(mounted()).toEqual([0, 1, 2]);
    await scrollTo(800 * 100 + 10);
    expect(mounted()).toEqual([98, 99, 100, 101, 102]);
    const requested = getSourceAsset.mock.calls.map((call) => call[2]);
    expect(requested).not.toContain('50.png');
    expect(requested).not.toContain('103.png');
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it('reports the topmost page while scrolling, and the last page once its end shows', async () => {
    const { reach, load, scrollTo } = await setup({ count: 5 });
    await load(0);
    await scrollTo(799);
    expect(reach).toHaveBeenLastCalledWith(1);
    await scrollTo(790);
    expect(reach).toHaveBeenLastCalledWith(0);
    await scrollTo(5 * 800 - HEIGHT);
    expect(reach).toHaveBeenLastCalledWith(4);
  });

  it('reopens at the saved page and holds it while pages load around it', async () => {
    const { strip, reach, load, pageTop } = await setup({ index: 100 });
    expect(strip.scrollTop).toBe(pageTop(100));
    await load(99, 100, 900);
    await load(100);
    await load(98, 100, 10);
    expect(strip.scrollTop).toBe(pageTop(100));
    strip.dispatchEvent(new Event('scroll'));
    expect(reach).not.toHaveBeenCalled();
  });

  it('does not advance a saved page near the end while heights are still estimates', async () => {
    const { strip, reach, load, pageTop } = await setup({ index: 6, count: 8 });
    await load(7, 100, 20);
    strip.dispatchEvent(new Event('scroll'));
    expect(reach).not.toHaveBeenCalled();
    await load(6, 100, 400);
    expect(strip.scrollTop).toBe(pageTop(6));
  });

  it('holds the place inside a page when the window is resized or zoomed', async () => {
    const { host, strip, box, load, scrollTo, pageTop } = await setup();
    await load(0);
    await scrollTo(800 * 10 + 200);
    box.clientWidth = 200;
    resizes.forEach((resize) => resize());
    await settle();
    expect(strip.scrollTop).toBe(pageTop(10) + 100);
    host.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.click();
    await settle();
    expect(strip.scrollTop).toBe(pageTop(10) + 125);
  });

  it('keeps the height of missing and unreadable pages so later pages stay put', async () => {
    const { page, pageHeight, pageTop, load } = await setup({ missing: [1] });
    await load(0);
    const before = pageTop(2);
    expect(page(1)!.textContent).toContain('Page 2 is unavailable');
    expect(pageHeight(1)).toBe(800);
    page(2)!.querySelector('img')!.dispatchEvent(new Event('error'));
    await settle();
    expect(page(2)!.textContent).toContain('Page 3 is unavailable');
    expect(pageHeight(2)).toBe(800);
    expect(pageTop(2)).toBe(before);
  });

  it('jumps to a page chosen with the slider', async () => {
    const { strip, state, load, pageTop } = await setup();
    await load(0);
    state.index = 60;
    await settle();
    expect(strip.scrollTop).toBe(pageTop(60));
  });

  it('goes to the first and last page with Home and End, holding the last page while it loads', async () => {
    const { strip, reach, load, pageTop } = await setup();
    await load(0);
    strip.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    await settle();
    expect(reach).toHaveBeenLastCalledWith(199);
    await load(198, 100, 900);
    await load(199, 100, 900);
    expect(strip.scrollTop).toBe(pageTop(199));
    strip.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    await settle();
    expect(reach).toHaveBeenLastCalledWith(0);
    expect(strip.scrollTop).toBe(0);
  });

  it('moves most of a screen with the next and previous buttons, inside the last page too', async () => {
    const { host, strip, load, reach } = await setup({ count: 1 });
    await load(0, 100, 500);
    const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('.comic-buttons button')].find((el) => el.textContent === label)!;
    button('Next').click();
    expect(strip.scrollTop).toBe(540);
    button('Prev').click();
    expect(strip.scrollTop).toBe(0);
    expect(reach).not.toHaveBeenCalled();
  });

  it('shows the series card below the last page', async () => {
    const { host } = await setup({ withEnd: true });
    expect(host.querySelector('.comic-strip-pages')!.nextElementSibling?.className).toBe('end-card');
  });

  it('toggles the controls with a tap anywhere and hides them once a touch scrolls', async () => {
    const { host, strip, reach } = await setup({ immersive: true });
    const toolbar = host.querySelector<HTMLElement>('.comic-toolbar')!;
    expect(toolbar.style.display).toBe('none');
    vi.spyOn(host.querySelector('.comic-viewport')!, 'getBoundingClientRect').mockReturnValue({ left: 0, width: WIDTH } as DOMRect);
    strip.dispatchEvent(new MouseEvent('click', { clientX: 390, bubbles: true }));
    await settle();
    expect(toolbar.style.display).toBe('');
    strip.dispatchEvent(new Event('touchcancel', { bubbles: true }));
    await settle();
    expect(host.querySelector('.comic-toolbar.comic-chrome-leave-active, .comic-toolbar[style*="none"]')).not.toBeNull();
    expect(reach).not.toHaveBeenCalled();
  });
});
