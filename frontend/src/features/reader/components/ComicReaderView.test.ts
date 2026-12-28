// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick, reactive } from 'vue';
import { mount } from '#testing/mount';
import ComicReaderView from './ComicReaderView.vue';
import { setAnimatePageTurns } from '@/composables/usePageTurnPreference';

const { getSourceAsset } = vi.hoisted(() => ({ getSourceAsset: vi.fn() }));
vi.mock('@/providers', () => ({ getBookshelfProvider: () => ({ getSourceAsset }) }));

let resize: () => void = () => {};
beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { resize = callback; } observe() {} disconnect() {} });
  getSourceAsset.mockReset().mockResolvedValue(new Blob(['image']));
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:comic'), revokeObjectURL: vi.fn() });
});

function setup(direction: 'ltr' | 'rtl' = 'ltr', missing = false, withEnd = false) {
  const state = reactive({ index: 2 });
  const pages = Array.from({ length: 8 }, (_, index) => ({ name: `${index}.png`, missing: missing && index === 2 }));
  const next = vi.fn(() => { state.index += 1; });
  const previous = vi.fn(() => { state.index -= 1; });
  const openBookDetail = vi.fn();
  const view = mount(ComicReaderView, { props: () => ({
    bookId: 'comic', sourceId: 'pages', title: 'Comic', pages, index: state.index,
    direction, percent: 38, loading: false, error: '', saveError: '', showBackNavigation: true,
    onNext: next, onPrevious: previous, onOpenBookDetail: openBookDetail
  }), slots: withEnd ? { end: () => h('button', { class: 'end-card' }, 'Continue') } : undefined });
  const viewport = view.host.querySelector<HTMLElement>('.comic-viewport')!;
  vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 400 } as DOMRect);
  const box = { clientWidth: 400, clientHeight: 300, scrollWidth: 400, scrollTop: 0, scrollLeft: 0 };
  for (const key of Object.keys(box) as (keyof typeof box)[]) {
    Object.defineProperty(viewport, key, { configurable: true, get: () => box[key], set: (value: number) => { box[key] = value; } });
  }
  resize();
  return { ...view, viewport, box, state, next, previous, openBookDetail };
}

function loadPage(host: Element, alt: string, width = 200, height = 300): HTMLImageElement {
  const img = host.querySelector<HTMLImageElement>(`img[alt="${alt}"]`)!;
  Object.defineProperties(img, { naturalWidth: { value: width }, naturalHeight: { value: height } });
  img.dispatchEvent(new Event('load'));
  return img;
}

function press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, ...init });
  document.dispatchEvent(event);
  return event;
}

async function settle() { await Promise.resolve(); await Promise.resolve(); await nextTick(); }

function touch(viewport: HTMLElement, from: number, to: number, multi = false): void {
  const item = (x: number) => ({ identifier: 1, clientX: x, clientY: 200 });
  function dispatch(type: string, touches: unknown[], changed: unknown[] = []) {
    const event = new Event(type);
    const list = (items: unknown[]) => Object.assign(items, { item: (index: number) => items[index] ?? null });
    Object.defineProperties(event, { touches: { value: list(touches) }, changedTouches: { value: list(changed) } });
    viewport.dispatchEvent(event);
  }
  dispatch('touchstart', [item(from)]);
  if (multi) dispatch('touchmove', [item(from), { ...item(from + 20), identifier: 2 }]);
  dispatch('touchend', [], [item(to)]);
}

describe('ComicReaderView', () => {
  it('opens book detail from the toolbar', () => {
    const { host, openBookDetail } = setup();
    [...host.querySelectorAll<HTMLButtonElement>('.comic-toolbar button')]
      .find((button) => button.textContent === 'Book details')?.click();
    expect(openBookDetail).toHaveBeenCalledOnce();
  });

  it.each(['ltr', 'rtl'] as const)('uses %s edge taps and swipes, without a synthetic click turning a second page', async (direction) => {
    const { viewport, next, previous } = setup(direction);
    viewport.dispatchEvent(new MouseEvent('click', { clientX: direction === 'ltr' ? 390 : 10 }));
    expect(next).toHaveBeenCalledOnce();
    viewport.dispatchEvent(new MouseEvent('click', { clientX: direction === 'ltr' ? 10 : 390 }));
    expect(previous).toHaveBeenCalledOnce();
    touch(viewport, direction === 'ltr' ? 300 : 100, direction === 'ltr' ? 100 : 300);
    viewport.dispatchEvent(new MouseEvent('click', { clientX: direction === 'ltr' ? 390 : 10 }));
    expect(next).toHaveBeenCalledTimes(2);
    touch(viewport, 100, 300, true);
    expect(next).toHaveBeenCalledTimes(2);
    expect(previous).toHaveBeenCalledOnce();
  });

  it('preloads two pages in both directions and keeps the old image until the requested page loads', async () => {
    const { host, state } = setup();
    await settle();
    expect(getSourceAsset.mock.calls.map((call) => call[2])).toEqual(['0.png', '1.png', '2.png', '3.png', '4.png']);
    host.querySelectorAll('img').forEach((img) => {
      if (img.alt === 'Page 2' || img.alt === 'Page 3') img.dispatchEvent(new Event('load'));
    });
    state.index = 3;
    await settle();
    const visible = () => [...host.querySelectorAll<HTMLElement>('.comic-page-image')].filter((el) => el.style.display !== 'none');
    expect(visible()[0].querySelector('img')?.alt).toBe('Page 3');
    host.querySelector<HTMLImageElement>('img[alt="Page 4"]')!.dispatchEvent(new Event('load'));
    await nextTick();
    expect(visible()[0].querySelector('img')?.alt).toBe('Page 4');
    expect(getSourceAsset.mock.calls.map((call) => call[2])).toContain('5.png');
    state.index = 1;
    await settle();
    expect(visible()[0].querySelector('img')?.alt).toBe('Page 2');
    expect(host.querySelectorAll('.comic-page-image').length).toBeLessThanOrEqual(6);
  });

  it('preserves missing and undecodable page positions and permits navigation', async () => {
    const { host, viewport, next } = setup('ltr', true);
    await settle();
    expect(host.textContent).toContain('Page 3 is unavailable');
    expect(getSourceAsset.mock.calls.map((call) => call[2])).not.toContain('2.png');
    viewport.dispatchEvent(new MouseEvent('click', { clientX: 390 }));
    await settle();
    host.querySelector<HTMLImageElement>('img[alt="Page 4"]')!.dispatchEvent(new Event('error'));
    await settle();
    expect(host.textContent).toContain('Page 4 is unavailable');
    expect(next).toHaveBeenCalledOnce();
  });

  it('renders an empty source without constructing an image', () => {
    const { host } = mount(ComicReaderView, { props: {
      bookId: 'empty', sourceId: 'pages', title: 'Empty', pages: [], index: 0, direction: 'ltr',
      percent: 0, loading: false, error: '', saveError: '', showBackNavigation: true
    } });
    expect(host.textContent).toContain('This source has no pages.');
    expect(host.querySelector('img')).toBeNull();
  });

  it('keeps the fit-height default without writing a preference', async () => {
    const { host } = setup();
    await settle();
    const img = loadPage(host, 'Page 3');
    await nextTick();
    expect(host.querySelector<HTMLSelectElement>('.comic-fit')!.value).toBe('fit-height');
    expect(img.style.width).toBe('200px');
    expect(img.style.height).toBe('300px');
    expect(window.localStorage.length).toBe(0);
  });

  it('switches fit modes and zooms with the toolbar and +, -, 0 keys, saving device preferences', async () => {
    const { host } = setup();
    await settle();
    const img = loadPage(host, 'Page 3');
    const select = host.querySelector<HTMLSelectElement>('.comic-fit')!;
    select.value = 'fit-width';
    select.dispatchEvent(new Event('change'));
    await nextTick();
    expect(img.style.width).toBe('400px');
    expect(img.style.height).toBe('600px');
    select.value = 'original';
    select.dispatchEvent(new Event('change'));
    select.focus();
    expect(press('+').defaultPrevented).toBe(true);
    press('=');
    await nextTick();
    expect(img.style.width).toBe('300px');
    expect(host.querySelector('.comic-zoom')!.textContent).toBe('150%');
    expect(press('+', { ctrlKey: true }).defaultPrevented).toBe(false);
    press('-');
    await nextTick();
    expect(window.localStorage.getItem('reader-comic-fit')).toBe('original');
    expect(window.localStorage.getItem('reader-comic-zoom')).toBe('125');
    press('0');
    await nextTick();
    expect(host.querySelector('.comic-zoom')!.textContent).toBe('100%');
    for (let i = 0; i < 12; i++) host.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.click();
    await nextTick();
    expect(host.querySelector('.comic-zoom')!.textContent).toBe('300%');
    expect(host.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.disabled).toBe(true);
  });

  it('restores the saved size when a reader opens', async () => {
    window.localStorage.setItem('reader-comic-fit', 'fit-width');
    window.localStorage.setItem('reader-comic-zoom', '200');
    const { host } = setup();
    await settle();
    const img = loadPage(host, 'Page 3');
    await nextTick();
    expect(img.style.width).toBe('800px');
    expect(host.querySelector('.comic-zoom')!.textContent).toBe('200%');
  });

  it.each([['ltr', 0], ['rtl', 600]] as const)('returns a %s page turn to the top start corner', async (direction, left) => {
    const { host, viewport, box, state } = setup(direction);
    await settle();
    loadPage(host, 'Page 3');
    loadPage(host, 'Page 4');
    box.scrollWidth = 1000;
    viewport.scrollTop = 500;
    viewport.scrollLeft = 300;
    state.index = 3;
    await settle();
    expect(box.scrollTop).toBe(0);
    expect(box.scrollLeft).toBe(left);
  });

  it('starts the first rtl page at its top-right corner once it loads', async () => {
    const { host, box } = setup('rtl');
    await settle();
    box.scrollWidth = 1000;
    loadPage(host, 'Page 3');
    await settle();
    expect(box.scrollLeft).toBe(600);
  });

  it('pans instead of turning on a horizontal swipe when the page overflows the width', async () => {
    const { viewport, box, next, previous } = setup();
    box.scrollWidth = 900;
    touch(viewport, 300, 100);
    touch(viewport, 100, 300);
    expect(next).not.toHaveBeenCalled();
    expect(previous).not.toHaveBeenCalled();
  });

  it('offers the set-cover action only when writes are enabled', async () => {
    const pages = [{ name: 'a.png', missing: false }, { name: 'b.png', missing: true }];
    const setCover = vi.fn();
    const state = reactive({ canSetCover: false, index: 0 });
    const view = mount(ComicReaderView, { props: () => ({
      bookId: 'comic', sourceId: 'pages', title: 'Comic', pages, index: state.index,
      direction: 'ltr', percent: 0, loading: false, error: '', saveError: '', showBackNavigation: true,
      canSetCover: state.canSetCover, onSetCover: setCover
    }) });
    const coverButton = () => [...view.host.querySelectorAll<HTMLButtonElement>('.comic-toolbar .button')]
      .find((button) => button.textContent?.trim() === 'Set as cover');
    expect(coverButton()).toBeUndefined();

    state.canSetCover = true;
    await nextTick();
    coverButton()!.click();
    expect(setCover).toHaveBeenCalledWith(0);

    state.index = 1;
    await nextTick();
    expect(coverButton()!.disabled).toBe(true);
  });

  it('keeps set-cover disabled until the target page is on screen', async () => {
    const pages = [{ name: 'a.png', missing: false }, { name: 'b.png', missing: false }];
    const setCover = vi.fn();
    const state = reactive({ index: 0 });
    const view = mount(ComicReaderView, { props: () => ({
      bookId: 'comic', sourceId: 'pages', title: 'Comic', pages, index: state.index,
      direction: 'ltr', percent: 0, loading: false, error: '', saveError: '', showBackNavigation: true,
      canSetCover: true, onSetCover: setCover
    }) });
    await settle();
    loadPage(view.host, 'Page 1');
    await nextTick();
    const coverButton = () => [...view.host.querySelectorAll<HTMLButtonElement>('.comic-toolbar .button')]
      .find((button) => button.textContent?.trim() === 'Set as cover')!;
    expect(coverButton().disabled).toBe(false);

    state.index = 1;
    await nextTick();
    expect(coverButton().disabled).toBe(true);

    await settle();
    loadPage(view.host, 'Page 2');
    await nextTick();
    coverButton().click();
    expect(setCover).toHaveBeenCalledWith(1);
  });

  describe('end page', () => {
    function buttons(host: Element) {
      const [previous, next] = host.querySelectorAll<HTMLButtonElement>('.comic-buttons .button');
      return { previous, next };
    }

    it('turns past the last page onto the end slot and back', async () => {
      const { host, viewport, state, next, previous } = setup('ltr', false, true);
      state.index = 7;
      await settle();
      expect(buttons(host).next.disabled).toBe(false);

      buttons(host).next.click();
      await settle();
      expect(next).not.toHaveBeenCalled();
      expect(host.querySelector('.end-card')).not.toBeNull();
      expect(buttons(host).next.disabled).toBe(true);

      host.querySelector<HTMLButtonElement>('.end-card')!.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 390 }));
      viewport.dispatchEvent(new MouseEvent('click', { clientX: 10 }));
      await settle();
      expect(previous).not.toHaveBeenCalled();
      expect(host.querySelector('.end-card')).toBeNull();
      expect(host.querySelector('.comic-count')?.textContent).toBe('8 / 8');
    });

    it('stops at the last page when there is no end slot', async () => {
      const { host, state, next } = setup();
      state.index = 7;
      await settle();
      expect(buttons(host).next.disabled).toBe(true);
      const view = host.querySelector('.comic-viewport')!;
      view.dispatchEvent(new MouseEvent('click', { clientX: 390 }));
      expect(next).not.toHaveBeenCalled();
    });
  });
});

describe('ComicReaderView immersive layout', () => {
  const HINT = 'Tap the center for controls';

  function setupImmersive(overrides: Record<string, unknown> = {}) {
    const state = reactive<Record<string, unknown>>({
      bookId: 'comic', sourceId: 'pages', title: 'Comic', index: 2, direction: 'ltr', percent: 38,
      pages: Array.from({ length: 8 }, (_, index) => ({ name: `${index}.png`, missing: false })),
      loading: false, error: '', saveError: '', coverStatus: '', showBackNavigation: true, immersive: true, ...overrides
    });
    const next = vi.fn(() => { state.index = (state.index as number) + 1; });
    const previous = vi.fn(() => { state.index = (state.index as number) - 1; });
    const { host } = mount(ComicReaderView, { props: () => ({ ...state, onNext: next, onPrevious: previous }) as never });
    const viewport = host.querySelector<HTMLElement>('.comic-viewport')!;
    if (viewport) vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 400 } as DOMRect);
    const shown = () => ['.comic-toolbar', '.comic-navigation']
      .map((selector) => host.querySelector<HTMLElement>(selector)!.style.display !== 'none');
    const click = async (clientX: number) => {
      viewport.dispatchEvent(new MouseEvent('click', { clientX }));
      await nextTick();
    };
    return { host, viewport, state, next, previous, shown, click };
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('hides both bars until a center tap and hides them on the next one', async () => {
    const { shown, click, next, previous } = setupImmersive();
    await vi.waitFor(() => expect(shown()).toEqual([false, false]));
    await click(200);
    expect(shown()).toEqual([true, true]);
    await click(200);
    await vi.waitFor(() => expect(shown()).toEqual([false, false]));
    expect(next).not.toHaveBeenCalled();
    expect(previous).not.toHaveBeenCalled();
  });

  it('toggles once for a touch followed by its synthetic click', async () => {
    const { viewport, shown, click } = setupImmersive();
    touch(viewport, 200, 200);
    await click(200);
    expect(shown()).toEqual([true, true]);
  });

  it.each([['ltr', 390, 300, 100], ['rtl', 10, 100, 300]] as const)('hides the bars after a %s edge tap or swipe turns the page', async (direction, edge, from, to) => {
    const { viewport, shown, click, next } = setupImmersive({ direction });
    await click(200);
    await click(edge);
    expect(next).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(shown()).toEqual([false, false]));
    await click(200);
    touch(viewport, from, to);
    await nextTick();
    expect(next).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(shown()).toEqual([false, false]));
  });

  it('keeps the bars while their own buttons and slider change the page', async () => {
    const { host, state, shown, click, next } = setupImmersive();
    await click(200);
    host.querySelectorAll<HTMLButtonElement>('.comic-buttons .button')[1].click();
    await nextTick();
    expect(next).toHaveBeenCalledOnce();
    expect(shown()).toEqual([true, true]);
    state.index = 6;
    await nextTick();
    expect(shown()).toEqual([true, true]);
  });

  it('finds the center of the visible area while pinch-zoomed and does not turn pages', async () => {
    vi.stubGlobal('visualViewport', { scale: 2, offsetLeft: 200, width: 200 });
    const { shown, click, next } = setupImmersive();
    await click(390);
    expect(next).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(shown()).toEqual([false, false]));
    await click(300);
    expect(shown()).toEqual([true, true]);
  });

  it.each([['loading', { loading: true }], ['failed', { error: 'broken' }], ['empty', { pages: [], index: 0 }]])('pins the bars while the book is %s', (_state, overrides) => {
    const { host, shown } = setupImmersive(overrides);
    expect(shown()).toEqual([true, true]);
    expect(host.textContent).not.toContain(HINT);
  });

  it('announces the page and save failures while the bars are hidden', async () => {
    const { host, state, shown } = setupImmersive({ saveError: 'offline' });
    await vi.waitFor(() => expect(shown()).toEqual([false, false]));
    expect(host.querySelector('.comic-message')!.textContent).toContain('Reading progress could not be saved');
    state.index = 3;
    await nextTick();
    expect(host.querySelector('.comic-live')!.textContent).toBe('4 / 8');
  });

  it('clears the cover message off the page after a few seconds', async () => {
    vi.useFakeTimers();
    const { host, state } = setupImmersive();
    state.coverStatus = 'Page 3 is now the cover.';
    await nextTick();
    expect(host.querySelector('.comic-cover-status')).not.toBeNull();
    vi.advanceTimersByTime(4_000);
    await nextTick();
    expect(host.querySelector('.comic-cover-status')).toBeNull();
  });

  it('shows the gesture hint once per device, apart from the text reader hint, and recalls it', async () => {
    window.localStorage.setItem('reader-mobile-gesture-hint-seen', '1');
    expect(setupImmersive().host.textContent).toContain(HINT);
    const { host, click } = setupImmersive();
    expect(host.textContent).not.toContain(HINT);
    await click(200);
    host.querySelector<HTMLButtonElement>('[aria-label="Show reading gestures"]')!.click();
    await nextTick();
    expect(host.textContent).toContain(HINT);
  });

  it('keeps the bars and shows no hint on a wide screen', async () => {
    const { host, shown, click } = setupImmersive({ immersive: false });
    expect(shown()).toEqual([true, true]);
    await click(200);
    await click(390);
    expect(shown()).toEqual([true, true]);
    expect(host.textContent).not.toContain(HINT);
    expect(host.querySelector('.comic-help')).toBeNull();
  });
});

describe('ComicReaderView page turn animation', () => {
  const animate = vi.fn(() => ({ id: '', cancel: vi.fn() }));

  beforeEach(() => {
    animate.mockClear();
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    setAnimatePageTurns(true);
  });

  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    setAnimatePageTurns(true);
  });

  async function loadShownPage(host: Element, index: number): Promise<void> {
    const img = await vi.waitFor(() => {
      const rendered = host.querySelector<HTMLImageElement>(`img[alt="Page ${index + 1}"]`);
      if (!rendered) throw new Error(`page ${index + 1} is not rendered`);
      return rendered;
    });
    img.dispatchEvent(new Event('load'));
    await settle();
  }

  async function openAtPage3(direction: 'ltr' | 'rtl' = 'ltr') {
    const view = setup(direction);
    await settle();
    loadPage(view.host, 'Page 3');
    await settle();
    return view;
  }

  function tapEdge(viewport: HTMLElement, side: 'left' | 'right'): void {
    viewport.dispatchEvent(new MouseEvent('click', { clientX: side === 'right' ? 390 : 10 }));
  }

  function entering(): { element: unknown; transform: unknown } {
    const calls = animate.mock.calls as unknown as [Keyframe[]][];
    return { element: animate.mock.contexts.at(-1), transform: calls.at(-1)![0][0].transform };
  }

  it.each([['ltr', 'right', 'translateX(32%)'], ['rtl', 'left', 'translateX(-32%)']] as const)(
    'slides the next %s page in from the reading side',
    async (direction, nextSide, transform) => {
      const { host, viewport } = await openAtPage3(direction);

      tapEdge(viewport, nextSide);
      await loadShownPage(host, 3);

      expect(animate).toHaveBeenCalledOnce();
      expect(entering()).toEqual({ element: host.querySelector('[data-page-index="3"] > img'), transform });
    }
  );

  it('slides the previous page in from the other side', async () => {
    const { host, viewport } = await openAtPage3();

    tapEdge(viewport, 'left');
    await loadShownPage(host, 1);

    expect(entering().transform).toBe('translateX(-32%)');
  });

  it('does not animate a page chosen without turning', async () => {
    const { host, state } = await openAtPage3();

    state.index = 3;
    await loadShownPage(host, 3);

    expect(animate).not.toHaveBeenCalled();
  });

  it('turns without animating when the preference is off', async () => {
    setAnimatePageTurns(false);
    const { host, viewport, next } = await openAtPage3();

    tapEdge(viewport, 'right');
    await loadShownPage(host, 3);

    expect(next).toHaveBeenCalledOnce();
    expect(animate).not.toHaveBeenCalled();
  });
});

describe('ComicReaderView two-page spreads', () => {
  function resizeWindow(width: number, height: number): void {
    vi.stubGlobal('innerWidth', width);
    vi.stubGlobal('innerHeight', height);
    window.dispatchEvent(new Event('resize'));
  }

  afterEach(() => { vi.unstubAllGlobals(); });

  async function open(options: { direction?: 'ltr' | 'rtl'; index?: number; count?: number; missing?: number; alone?: boolean; canSetCover?: boolean } = {}) {
    const { direction = 'ltr', index = 2, count = 6, missing, alone = true, canSetCover = false } = options;
    window.localStorage.setItem('reader-comic-two-pages', 'true');
    if (!alone) window.localStorage.setItem('reader-comic-first-page-alone', 'false');
    resizeWindow(1200, 800);
    const state = reactive({ index });
    const select = vi.fn((page: number) => { state.index = page; });
    const setCover = vi.fn();
    const pages = Array.from({ length: count }, (_, page) => ({ name: `${page}.png`, missing: page === missing }));
    const view = mount(ComicReaderView, { props: () => ({
      bookId: 'comic', sourceId: 'pages', title: 'Comic', pages, index: state.index, direction,
      percent: 0, loading: false, error: '', saveError: '', showBackNavigation: true,
      canSetCover, onSelect: select, onSetCover: setCover
    }) });
    const viewport = view.host.querySelector<HTMLElement>('.comic-viewport')!;
    Object.defineProperties(viewport, { clientWidth: { value: 400 }, clientHeight: { value: 300 } });
    resize();
    await settle();
    const { host } = view;
    return {
      host, state, select, setCover,
      count: () => host.querySelector('.comic-count')!.textContent,
      shown: () => [...host.querySelectorAll<HTMLElement>('.comic-page-image')]
        .filter((el) => el.style.display !== 'none').map((el) => Number(el.dataset.pageIndex)),
      side: (page: number) => host.querySelector(`[data-page-index="${page}"]`)!.className.match(/comic-page-(left|right)/)?.[1],
      button: (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find((el) => el.textContent?.trim() === label),
      loadAll: async () => {
        await settle();
        host.querySelectorAll('img').forEach((img) => { loadPage(host, img.alt); });
        await settle();
      }
    };
  }

  it('starts with one page and offers the toggles only in a wide window', async () => {
    resizeWindow(1200, 800);
    const { host } = setup();
    const labels = () => [...host.querySelectorAll('.comic-spread-options button')].map((el) => el.textContent);
    await nextTick();
    expect(labels()).toEqual(['Two pages']);
    expect(host.querySelector('.comic-count')!.textContent).toBe('3 / 8');

    host.querySelector<HTMLButtonElement>('.comic-spread-options button')!.click();
    await nextTick();
    expect(labels()).toEqual(['Two pages', 'First page alone']);
    expect(host.querySelector('.comic-count')!.textContent).toBe('2–3 / 8');
    expect(window.localStorage.getItem('reader-comic-two-pages')).toBe('true');

    resizeWindow(800, 1200);
    await nextTick();
    expect(labels()).toEqual([]);
    expect(host.querySelector('.comic-count')!.textContent).toBe('3 / 8');
  });

  it.each([['ltr', 'left', 'right'], ['rtl', 'right', 'left']] as const)(
    'puts the earlier %s page on the %s in half of the width',
    async (direction, earlier, later) => {
      const reader = await open({ direction });
      await reader.loadAll();
      expect(reader.shown()).toEqual([1, 2]);
      expect([reader.side(1), reader.side(2)]).toEqual([earlier, later]);
      expect(reader.host.querySelector<HTMLImageElement>('img[alt="Page 2"]')!.style.width).toBe('200px');
    }
  );

  it('turns whole spreads and leaves the first and last pages alone', async () => {
    const reader = await open();
    const [previous, next] = reader.host.querySelectorAll<HTMLButtonElement>('.comic-buttons .button');
    await reader.loadAll();
    next.click();
    await reader.loadAll();
    expect(reader.select).toHaveBeenLastCalledWith(3);
    expect(reader.count()).toBe('4–5 / 6');
    next.click();
    await reader.loadAll();
    expect(reader.shown()).toEqual([5]);
    expect(reader.count()).toBe('6 / 6');
    expect(next.disabled).toBe(true);
    for (const expected of ['4–5 / 6', '2–3 / 6', '1 / 6']) {
      previous.click();
      await reader.loadAll();
      expect(reader.count()).toBe(expected);
    }
    expect(reader.shown()).toEqual([0]);
    expect(previous.disabled).toBe(true);
  });

  it('re-pairs around the current page when the first page stops being alone', async () => {
    const reader = await open();
    await reader.loadAll();
    reader.button('First page alone')!.click();
    await reader.loadAll();
    expect(reader.shown()).toEqual([2, 3]);
    expect(reader.state.index).toBe(2);
    expect(window.localStorage.getItem('reader-comic-first-page-alone')).toBe('false');
  });

  it('keeps the current page when two pages are switched off', async () => {
    const reader = await open({ index: 3 });
    await reader.loadAll();
    reader.button('Two pages')!.click();
    await reader.loadAll();
    expect(reader.shown()).toEqual([3]);
    expect(reader.select).not.toHaveBeenCalled();
  });

  it('records the last page once the last pair is on screen', async () => {
    const reader = await open({ index: 4, alone: false });
    await reader.loadAll();
    expect(reader.shown()).toEqual([4, 5]);
    expect(reader.select).toHaveBeenCalledExactlyOnceWith(5);
  });

  it('keeps a missing page in its half and covers with the other one', async () => {
    const reader = await open({ missing: 1, canSetCover: true });
    await reader.loadAll();
    expect(reader.shown()).toEqual([1, 2]);
    expect([reader.side(1), reader.side(2)]).toEqual(['left', 'right']);
    expect(reader.host.querySelector('[data-page-index="1"]')!.textContent).toContain('Page 2 is unavailable');
    reader.button('Set as cover')!.click();
    expect(reader.setCover).toHaveBeenCalledWith(2);
  });

  it('keeps the old spread until both new pages have loaded', async () => {
    const reader = await open();
    await reader.loadAll();
    reader.state.index = 5;
    await settle();
    reader.state.index = 3;
    await settle();
    expect(reader.shown()).toEqual([3, 4]);
    const far = await open({ count: 12 });
    await far.loadAll();
    far.state.index = 7;
    await settle();
    loadPage(far.host, 'Page 8');
    await settle();
    expect(far.shown()).toEqual([1, 2]);
    loadPage(far.host, 'Page 9');
    await settle();
    expect(far.shown()).toEqual([7, 8]);
  });
});

describe('ComicReaderView with a pdf document', () => {
  function pdfDocument() {
    const render = vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() }));
    const getPage = vi.fn(async () => ({
      getViewport: ({ scale }: { scale: number }) => ({ width: 200 * scale, height: 300 * scale }),
      render
    }));
    return { getPage } as unknown as import('pdfjs-dist/legacy/build/pdf.mjs').PDFDocumentProxy;
  }

  function setupPdf(overrides: Record<string, unknown> = {}, slots?: Record<string, () => unknown>) {
    const state = reactive({ index: 1 });
    const next = vi.fn(() => { state.index += 1; });
    const previous = vi.fn(() => { state.index -= 1; });
    const view = mount(ComicReaderView, { props: () => ({
      bookId: 'paper', sourceId: 'original', title: 'Paper',
      pages: Array.from({ length: 3 }, (_, index) => ({ name: String(index + 1), missing: false })),
      index: state.index, direction: 'ltr', percent: 67, loading: false, error: '', saveError: '',
      showBackNavigation: true, canSetCover: false, pdfDocument: pdfDocument(),
      onNext: next, onPrevious: previous, ...overrides
    }), slots: slots as never });
    return { ...view, state, next, previous };
  }

  it('draws pages on canvases and turns them with the comic edge taps', async () => {
    const { host, next, previous } = setupPdf();
    await settle();
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('canvas[aria-label="Page 2"]')).not.toBeNull();
    expect(host.querySelector('.comic-count')?.textContent).toBe('2 / 3');

    const viewport = host.querySelector<HTMLElement>('.comic-viewport')!;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 400 } as DOMRect);
    viewport.dispatchEvent(new MouseEvent('click', { clientX: 390 }));
    expect(next).toHaveBeenCalledOnce();
    viewport.dispatchEvent(new MouseEvent('click', { clientX: 10 }));
    expect(previous).toHaveBeenCalledOnce();
  });

  it('hides the bars over a pdf page until a center tap', async () => {
    const { host } = setupPdf({ immersive: true });
    await settle();
    const toolbar = host.querySelector<HTMLElement>('.comic-toolbar')!;
    expect(toolbar.style.display).toBe('none');
    const viewport = host.querySelector<HTMLElement>('.comic-viewport')!;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 400 } as DOMRect);
    viewport.dispatchEvent(new MouseEvent('click', { clientX: 200 }));
    await nextTick();
    expect(toolbar.style.display).toBe('');
  });

  it('shows the error actions beside retry', () => {
    const { host } = setupPdf(
      { error: 'This PDF could not be opened. The file may be damaged.' },
      { 'error-actions': () => h('button', { class: 'download-original' }, 'Download original') }
    );
    const alert = host.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('This PDF could not be opened.');
    expect(alert.querySelector('.download-original')).not.toBeNull();
    expect(host.querySelector('canvas')).toBeNull();
  });
});
