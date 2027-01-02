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
  viewer: { toc: [{ title: 'One', target: 'ch1.xhtml' }], next: vi.fn(), previous: vi.fn(), goTo: vi.fn(), refit: vi.fn(), destroy: vi.fn() }
}));
vi.mock('vue-router', () => ({ useRoute: () => ({ fullPath: '/' }), useRouter: () => ({ replace: mocks.leave, push: vi.fn() }) }));
vi.mock('@/features/reader/utils/epubViewer', () => ({ openEpubViewer: mocks.open }));
vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({ getBook: async () => ({ title: 'My book' }), downloadSource: mocks.file })
}));
vi.mock('@/storage/epubPositions', () => ({ getEpubPosition: () => 'saved-cfi', saveEpubPosition: mocks.save }));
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
  mocks.file.mockResolvedValue({ blob: { arrayBuffer: async () => new ArrayBuffer(4) }, name: 'book.epub' });
});

describe('EpubOriginalView', () => {
  it('reopens at the saved position and saves the next one', async () => {
    const { host } = await openPage();
    expect(mocks.open.mock.calls[0][2]).toBe('saved-cfi');
    viewerEvents().onRelocated({ cfi: 'new-cfi', href: 'ch1.xhtml' });
    expect(mocks.save).toHaveBeenCalledWith('book', 'epub', 'new-cfi');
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
