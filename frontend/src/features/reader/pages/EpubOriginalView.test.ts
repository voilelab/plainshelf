// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../../../../testing/mount';
import EpubOriginalView from './EpubOriginalView.vue';

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  download: vi.fn(),
  file: vi.fn(),
  save: vi.fn(),
  leave: vi.fn(),
  locations: { starts: [{ section: 0, textBefore: 0, cfi: 'epubcfi(/6/2!/4/2/1:0)' }, { section: 0, textBefore: 500, cfi: 'epubcfi(/6/2!/4/4/1:0)' }, { section: 1, textBefore: 0, cfi: 'epubcfi(/6/4!/4/2/1:0)' }, { section: 1, textBefore: 500, cfi: 'epubcfi(/6/4!/4/4/1:0)' }], end: 'epubcfi(/6/4!/4/4/1:9)', tocOffsets: [0] },
  stored: vi.fn(),
  store: vi.fn(),
  viewer: { toc: [{ title: 'One', target: 'ch1.xhtml' }], next: vi.fn(), previous: vi.fn(), goTo: vi.fn(), refit: vi.fn(), locate: vi.fn(), search: { find: vi.fn(), cfiOf: vi.fn() }, mark: vi.fn(), destroy: vi.fn() }
}));
vi.mock('vue-router', () => ({ useRoute: () => ({ fullPath: '/' }), useRouter: () => ({ replace: mocks.leave, push: vi.fn() }) }));
vi.mock('@/features/reader/utils/epubViewer', () => ({ openEpubViewer: mocks.open }));
vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({ getBook: async () => ({ title: 'My book' }), downloadSource: mocks.file })
}));
vi.mock('@/storage/epubPositions', () => ({ getEpubPosition: () => 'saved-cfi', saveEpubPosition: mocks.save }));
vi.mock('@/storage/epubLocations', () => ({
  epubFingerprint: () => 'print', getEpubLocations: mocks.stored, saveEpubLocations: mocks.store
}));
vi.mock('@/composables/useBookActions', async () => {
  const { ref } = await import('vue');
  return { useBookActions: () => ({ downloading: ref(false), actionError: ref(''), downloadSource: mocks.download }) };
});

const flushPromises = () => new Promise((resolve) => setTimeout(resolve));

async function openPage() {
  const mounted = mount(EpubOriginalView, { props: { bookId: 'book', sourceId: 'epub' } });
  await flushPromises();
  return mounted;
}
const button = (host: HTMLElement, name: string) =>
  [...host.querySelectorAll('button')].find((candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === name)!;
const viewerEvents = () => mocks.open.mock.calls[0][3];
const press = (key: string, init: KeyboardEventInit = {}) =>
  document.dispatchEvent(new KeyboardEvent('keydown', { key, ...init }));
const controlsOpen = (host: HTMLElement) => host.querySelector('.reader-toggle')!.getAttribute('aria-expanded') === 'true';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.open.mockResolvedValue(mocks.viewer);
  mocks.viewer.locate.mockResolvedValue(mocks.locations);
  mocks.stored.mockResolvedValue(null);
  mocks.store.mockResolvedValue(undefined);
  mocks.file.mockResolvedValue({ blob: { arrayBuffer: async () => new ArrayBuffer(4) }, name: 'book.epub' });
});

describe('EpubOriginalView', () => {
  it('reopens at the saved position and saves the next one', async () => {
    const { host } = await openPage();
    expect(mocks.open.mock.calls[0][2]).toBe('saved-cfi');
    viewerEvents().onRelocated({ cfi: 'epubcfi(/6/4!/4/2/1:0)', href: 'ch1.xhtml', atEnd: false, place: { section: 1, textBefore: 0 } });
    expect(mocks.save).toHaveBeenCalledWith('book', 'epub', 'epubcfi(/6/4!/4/2/1:0)');
    expect(host.textContent).toContain('may look different');
  });

  it.each([
    ['ltr', mocks.viewer.next, mocks.viewer.previous],
    ['rtl', mocks.viewer.previous, mocks.viewer.next]
  ] as const)('turns a %s book by key, side and swipe', async (direction, towardRight, towardLeft) => {
    const { host } = await openPage();
    host.querySelector<HTMLElement>('.reader-main')!.getBoundingClientRect = () => new DOMRect(100, 0, 400, 600);
    const { onDirection, onTap, onSwipe } = viewerEvents();
    onDirection(direction);
    press('ArrowRight');
    onTap({ clientX: 480, clientY: 300 }, 1, false);
    onSwipe('next');
    expect(towardRight).toHaveBeenCalledTimes(3);
    expect(towardLeft).not.toHaveBeenCalled();
    press('ArrowLeft');
    onTap({ clientX: 120, clientY: 300 }, 1, false);
    onSwipe('previous');
    expect(towardLeft).toHaveBeenCalledTimes(3);

    vi.clearAllMocks();
    onTap({ clientX: 480, clientY: 300 }, 1, true);
    expect(mocks.viewer.next).not.toHaveBeenCalled();
    expect(mocks.viewer.previous).not.toHaveBeenCalled();
    for (const key of ['ArrowDown', 'PageDown', ' ']) press(key);
    expect(mocks.viewer.next).toHaveBeenCalledTimes(3);
    for (const key of ['ArrowUp', 'PageUp']) press(key);
    press(' ', { shiftKey: true });
    expect(mocks.viewer.previous).toHaveBeenCalledTimes(3);
  });

  it('opens the controls from the middle of the page, and Escape closes them before it leaves', async () => {
    const { host } = await openPage();
    host.querySelector<HTMLElement>('.reader-main')!.getBoundingClientRect = () => new DOMRect(0, 0, 400, 600);
    expect(controlsOpen(host)).toBe(false);
    viewerEvents().onTap({ clientX: 200, clientY: 300 }, 1, false);
    await flushPromises();
    expect(controlsOpen(host)).toBe(true);
    press('Escape');
    await flushPromises();
    expect(controlsOpen(host)).toBe(false);
    expect(mocks.leave).not.toHaveBeenCalled();
    press('Escape');
    expect(mocks.leave).toHaveBeenCalledWith('/books/book');
  });

  describe('progress', () => {
    const [first, second, third, fourth] = mocks.locations.starts.map(({ cfi }) => cfi);
    const arrive = async (cfi: string, atEnd = false) => {
      await flushPromises();
      const place = mocks.locations.starts.find((start) => start.cfi === cfi)!;
      viewerEvents().onRelocated({ cfi, href: 'ch1.xhtml', atEnd, place });
      await flushPromises();
    };
    const bar = (host: HTMLElement) => host.querySelector<HTMLElement>('[role="slider"]');
    const shownPercent = (host: HTMLElement) => bar(host)?.getAttribute('aria-valuenow');
    const seek = (host: HTMLElement, key: string) => {
      bar(host)!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      bar(host)!.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    };

    it('returns from bar, contents and link jumps, but not from page turns', async () => {
      const { host } = await openPage();
      await arrive(first);
      await arrive(second);
      expect(shownPercent(host)).toBe('25');
      expect(button(host, 'Return to where you were').disabled).toBe(true);

      seek(host, 'End');
      expect(mocks.viewer.goTo).toHaveBeenLastCalledWith(mocks.locations.end);
      await arrive(fourth, true);
      expect(shownPercent(host)).toBe('100');

      button(host, 'Contents').click();
      await flushPromises();
      [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find(({ textContent }) => textContent?.includes('One'))!.click();
      expect(mocks.viewer.goTo).toHaveBeenLastCalledWith('ch1.xhtml');
      await arrive(first);
      viewerEvents().onLink();
      await arrive(third);

      press('ArrowLeft', { altKey: true });
      expect(mocks.viewer.goTo).toHaveBeenLastCalledWith(first);
      await arrive(first);
      button(host, 'Return to where you were').click();
      expect(mocks.viewer.goTo).toHaveBeenLastCalledWith(fourth);
      await arrive(fourth, true);
      press('ArrowLeft', { altKey: true });
      expect(mocks.viewer.goTo).toHaveBeenLastCalledWith(second);
      await arrive(second);
      expect(button(host, 'Return to where you were').disabled).toBe(true);
      press('ArrowRight', { altKey: true });
      expect(mocks.viewer.goTo).toHaveBeenLastCalledWith(fourth);
      expect(mocks.viewer.next).not.toHaveBeenCalled();
    });

    it('keeps the chosen percentage when the page shown did not change', async () => {
      const { host } = await openPage();
      await arrive(second);
      seek(host, 'PageUp');
      seek(host, 'PageUp');
      await arrive(second);
      expect(shownPercent(host)).toBe('25');
      seek(host, 'PageUp');
      seek(host, 'End');
      await arrive(second);
      expect(shownPercent(host)).toBe('100');
      await arrive(third);
      expect(shownPercent(host)).toBe('50');
    });

    it('returns from a search to where it began, whatever was looked at', async () => {
      const hits = ['one', 'two'].map((match, index) => ({
        sectionIndex: 1, spineIndex: index, blockIndex: 0, occurrence: 0, before: '', match, after: ''
      }));
      mocks.viewer.search.find.mockImplementation(async (_query, { onHits }) => onHits(hits));
      mocks.viewer.search.cfiOf.mockImplementation(async (hit) => (hit === hits[0] ? third : fourth));
      const { host } = await openPage();
      await arrive(second);

      press('f', { ctrlKey: true });
      await flushPromises();
      const input = document.querySelector<HTMLInputElement>('.reader-search-input')!;
      input.value = 'Word';
      input.dispatchEvent(new Event('input'));
      await vi.waitFor(() => expect(document.querySelectorAll('.reader-search-hit')).toHaveLength(2));
      expect(mocks.viewer.search.find.mock.calls[0][0]).toBe('word');
      document.querySelector<HTMLElement>('.reader-search-hit')!.click();
      await vi.waitFor(() => expect(mocks.viewer.goTo).toHaveBeenLastCalledWith(third));
      expect(mocks.viewer.mark).toHaveBeenLastCalledWith(hits[0], 'word');
      await arrive(third);

      press('ArrowRight');
      await arrive(second);
      host.querySelectorAll<HTMLElement>('.reader-find button')[2].click();
      await vi.waitFor(() => expect(mocks.viewer.goTo).toHaveBeenLastCalledWith(fourth));
      await arrive(fourth);

      press('Escape');
      await flushPromises();
      expect(mocks.leave).not.toHaveBeenCalled();
      expect(mocks.viewer.mark).toHaveBeenLastCalledWith(null, '');
      expect(host.querySelector('.reader-find')).toBeNull();
      press('ArrowLeft', { altKey: true });
      expect(mocks.viewer.goTo).toHaveBeenLastCalledWith(second);
    });

    it('reuses positions kept on this device', async () => {
      mocks.stored.mockResolvedValue(mocks.locations);
      const { host } = await openPage();
      await arrive(third);
      expect(shownPercent(host)).toBe('50');
      expect(mocks.viewer.locate).not.toHaveBeenCalled();
      expect(mocks.store).not.toHaveBeenCalled();
    });

    it('turns pages while positions are worked out, and shows no percentage if that fails', async () => {
      let fail: (reason: Error) => void = () => {};
      mocks.viewer.locate.mockReturnValue(new Promise((_, reject) => { fail = reject; }));
      const { host } = await openPage();
      await arrive(first);
      expect(host.textContent).toContain('Working out positions');
      press('ArrowRight');
      expect(mocks.viewer.next).toHaveBeenCalledTimes(1);

      fail(new Error('broken chapter'));
      await flushPromises();
      expect(host.textContent).toContain('Position in the book is not available');
      expect(bar(host)).toBeNull();
      expect(host.textContent).not.toMatch(/\d+%/);
      expect(mocks.store).not.toHaveBeenCalled();
    });

    it('stops working out positions when the page is left', async () => {
      mocks.viewer.locate.mockReturnValue(new Promise(() => {}));
      const { app } = await openPage();
      const [signal] = mocks.viewer.locate.mock.calls[0];
      app.unmount();
      expect(signal.aborted).toBe(true);
    });
  });

  it('keeps buttons beside a page whose input never arrives', async () => {
    const { host } = await openPage();
    expect(button(host, 'Reading controls').classList).toContain('reader-toggle');
    viewerEvents().onInputDelivery(false);
    await flushPromises();
    const navigation = host.querySelector<HTMLElement>('.epub-navigation-fixed')!;
    button(navigation, 'Next').click();
    expect(mocks.viewer.next).toHaveBeenCalledTimes(1);
    button(navigation, 'Reading controls').click();
    await flushPromises();
    expect(controlsOpen(host)).toBe(true);
  });

  it('keeps the notice and the download when the file cannot be shown', async () => {
    mocks.open.mockRejectedValue(new Error('internal detail'));
    const { host } = await openPage();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('damaged or not supported');
    expect(controlsOpen(host)).toBe(true);
    expect(host.textContent).not.toContain('internal detail');
    expect(host.textContent).toContain('may look different');
    button(host, 'Download original').click();
    expect(mocks.download).toHaveBeenCalledWith('book', 'epub');
  });

  it('retries a failed download of the file', async () => {
    mocks.file.mockRejectedValueOnce(new Error('offline'));
    const { host } = await openPage();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('offline');
    button(host, 'Retry').click();
    await flushPromises();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(button(host, 'Next').disabled).toBe(false);
  });

  it('closes a book that finishes opening after the page is left', async () => {
    let finish: (viewer: typeof mocks.viewer) => void = () => {};
    mocks.open.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const { app } = await openPage();
    app.unmount();
    finish(mocks.viewer);
    await flushPromises();
    expect(mocks.viewer.destroy).toHaveBeenCalledTimes(1);
  });
});
