// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../../../../testing/mount';
import { ApiError } from '@/api/client';
import { screenBackdrop } from '@/composables/useScreenBackdrop';
import EpubOriginalView from './EpubOriginalView.vue';

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  download: vi.fn(),
  file: vi.fn(),
  save: vi.fn(),
  viewer: { toc: [{ title: 'One', target: 'ch1.xhtml' }], next: vi.fn(), previous: vi.fn(), goTo: vi.fn(), destroy: vi.fn() }
}));
vi.mock('vue-router', () => ({ useRoute: () => ({ fullPath: '/' }), useRouter: () => ({}) }));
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
  [...host.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === name)!;
const viewerEvents = () => mocks.open.mock.calls[0][3];
const press = (key: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key }));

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

  it('is a dark page to the system bars', async () => {
    await openPage();
    expect(screenBackdrop.value).toBe('dark');
  });

  it('turns pages with the arrow that points forward in the book', async () => {
    await openPage();
    press('ArrowRight');
    expect(mocks.viewer.next).toHaveBeenCalledTimes(1);
    viewerEvents().onDirection('rtl');
    press('ArrowRight');
    expect(mocks.viewer.previous).toHaveBeenCalledTimes(1);
    press('ArrowLeft');
    expect(mocks.viewer.next).toHaveBeenCalledTimes(2);
  });

  it('keeps the notice and the download when the file cannot be shown', async () => {
    mocks.open.mockRejectedValue(new Error('internal detail'));
    const { host } = await openPage();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('damaged or not supported');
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

  it('explains in the interface language that the book is not downloaded', async () => {
    mocks.file.mockRejectedValueOnce(new ApiError('raw source text', { status: 503, code: 'BOOK_NOT_DOWNLOADED' }));
    const { host } = await openPage();
    const alert = host.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain('This book is not downloaded to this device');
    expect(alert).not.toContain('raw source text');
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
