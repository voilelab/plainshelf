/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  resolve: vi.fn((to: unknown) => ({
    href:
      typeof to === 'string'
        ? to
        : `${(to as { path: string }).path}${
            (to as { query?: { section?: string } }).query?.section !== undefined
              ? `?section=${(to as { query: { section: string } }).query.section}`
              : ''
          }`
  })),
  showToast: vi.fn(),
  isWebRuntime: vi.fn(() => false),
  getReaderLaunchMode: vi.fn(() => 'new-reader' as 'new-reader' | 'in-window'),
  opensPdfExternally: false,
  openExternally: vi.fn(),
  getBook: vi.fn(),
  openDesktopReader: undefined as undefined | ((bookId: string, section?: number) => Promise<void>)
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push, resolve: mocks.resolve })
}));

vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({ getBook: mocks.getBook }),
  isWebRuntime: mocks.isWebRuntime
}));

vi.mock('@/composables/useReaderLaunchPreference', () => ({
  getReaderLaunchMode: mocks.getReaderLaunchMode
}));

vi.mock('@/composables/useExternalOpen', () => ({
  useExternalOpen: () => ({
    opensPdfExternally: { value: mocks.opensPdfExternally },
    openExternally: mocks.openExternally
  })
}));

vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ showToast: mocks.showToast })
}));

vi.mock('@/i18n', () => ({ t: (key: string) => key }));

import { useReaderLaunch } from './useReaderLaunch';
import { useShelvesStore } from './useShelvesStore';

const shelvesStore = useShelvesStore();

function selectShelfOfKind(kind: 'local' | 'virtual'): void {
  shelvesStore.shelves.value = [{ id: 'shelf', name: 'Shelf', kind }];
  shelvesStore.selectedShelfID.value = 'shelf';
}

beforeEach(() => selectShelfOfKind('local'));

describe('useReaderLaunch launchReader', () => {
  let openSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isWebRuntime.mockReturnValue(false);
    mocks.getReaderLaunchMode.mockReturnValue('new-reader');
    mocks.openDesktopReader = undefined;
    openSpy = vi.spyOn(window, 'open').mockReturnValue({} as Window);
  });

  it('opens the reader in a new tab on a web build instead of navigating in place', () => {
    mocks.isWebRuntime.mockReturnValue(true);
    const { launchReader } = useReaderLaunch();

    launchReader('book-1');

    expect(openSpy).toHaveBeenCalledWith('/reader/book-1', '_blank', 'noopener,noreferrer');
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('carries the section index into the new-tab URL on a web build', () => {
    mocks.isWebRuntime.mockReturnValue(true);
    const { launchReader } = useReaderLaunch();

    launchReader('book-1', 3);

    expect(openSpy).toHaveBeenCalledWith('/reader/book-1?section=3', '_blank', 'noopener,noreferrer');
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('navigates in place via router.push on a non-web build', () => {
    mocks.isWebRuntime.mockReturnValue(false);
    const { launchReader } = useReaderLaunch();

    launchReader('book-1', 3);

    expect(mocks.push).toHaveBeenCalledWith({ path: '/reader/book-1', query: { section: '3' } });
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('opens the standalone reader on the desktop app instead of navigating in place', () => {
    const openReader = vi.fn().mockResolvedValue(undefined);
    mocks.openDesktopReader = openReader;
    const { launchReader } = useReaderLaunch();

    launchReader('book-1');

    expect(openReader).toHaveBeenCalledWith('book-1', undefined);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();
    expect(mocks.showToast).not.toHaveBeenCalled();
  });

  it('reads a virtual shelf in place without trying the standalone reader', () => {
    selectShelfOfKind('virtual');
    const openReader = vi.fn().mockRejectedValue(new Error('no local folder'));
    mocks.openDesktopReader = openReader;

    useReaderLaunch().launchReader('book-1', 3);

    expect(mocks.push).toHaveBeenCalledWith({ path: '/reader/book-1', query: { section: '3' } });
    expect(openReader).not.toHaveBeenCalled();
    expect(mocks.showToast).not.toHaveBeenCalled();
  });

  it('falls back to the in-app reader when the standalone reader will not launch', async () => {
    const openReader = vi.fn().mockRejectedValue(new Error('not installed'));
    mocks.openDesktopReader = openReader;
    const { launchReader } = useReaderLaunch();

    launchReader('book-1');

    await vi.waitFor(() => expect(mocks.push).toHaveBeenCalledWith({ path: '/reader/book-1' }));
    expect(openReader).toHaveBeenCalledWith('book-1', undefined);
    expect(mocks.showToast).toHaveBeenCalledWith('bookDetail.messages.readerLaunchFailed');
  });

  it('opens the standalone reader at the chapter on a desktop chapter jump', () => {
    const openReader = vi.fn().mockResolvedValue(undefined);
    mocks.openDesktopReader = openReader;
    const { launchReader } = useReaderLaunch();

    launchReader('book-1', 3);

    expect(openReader).toHaveBeenCalledWith('book-1', 3);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('falls back to the in-app reader at the chapter when a chapter jump will not launch', async () => {
    const openReader = vi.fn().mockRejectedValue(new Error('not installed'));
    mocks.openDesktopReader = openReader;
    const { launchReader } = useReaderLaunch();

    launchReader('book-1', 3);

    await vi.waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith({ path: '/reader/book-1', query: { section: '3' } })
    );
    expect(openReader).toHaveBeenCalledWith('book-1', 3);
    expect(mocks.showToast).toHaveBeenCalledWith('bookDetail.messages.readerLaunchFailed');
  });

  // HTML Standard window.open returns null with noopener even when opening succeeds.
  it('does not navigate the original tab on a web build even when window.open returns null', () => {
    mocks.isWebRuntime.mockReturnValue(true);
    openSpy.mockReturnValue(null);
    const { launchReader } = useReaderLaunch();

    launchReader('book-1');

    expect(openSpy).toHaveBeenCalledWith('/reader/book-1', '_blank', 'noopener,noreferrer');
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('navigates in place on a web build when the preference is in-window', () => {
    mocks.isWebRuntime.mockReturnValue(true);
    mocks.getReaderLaunchMode.mockReturnValue('in-window');
    const { launchReader } = useReaderLaunch();

    launchReader('book-1', 3);

    expect(mocks.push).toHaveBeenCalledWith({ path: '/reader/book-1', query: { section: '3' } });
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('navigates in place on the desktop app when the preference is in-window', () => {
    const openReader = vi.fn().mockResolvedValue(undefined);
    mocks.openDesktopReader = openReader;
    mocks.getReaderLaunchMode.mockReturnValue('in-window');
    const { launchReader } = useReaderLaunch();

    launchReader('book-1');

    expect(mocks.push).toHaveBeenCalledWith({ path: '/reader/book-1' });
    expect(openReader).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();
    expect(mocks.showToast).not.toHaveBeenCalled();
  });
});

describe('useReaderLaunch with PDFs set to the default program', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isWebRuntime.mockReturnValue(false);
    mocks.getReaderLaunchMode.mockReturnValue('in-window');
    mocks.openDesktopReader = undefined;
    mocks.opensPdfExternally = true;
  });

  afterEach(() => {
    mocks.opensPdfExternally = false;
  });

  it('opens the current source of a PDF there', async () => {
    mocks.getBook.mockResolvedValue({ id: 'book-1', format: 'pdf', current_source: 'src' });
    useReaderLaunch().launchReader('book-1');

    await vi.waitFor(() => expect(mocks.openExternally).toHaveBeenCalledWith('book-1', 'src'));
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it.each([
    ['an EPUB conversion', () => Promise.resolve({ id: 'book-1', format: 'md', current_source: 'src' })],
    ['a book that cannot be looked up', () => Promise.reject(new Error('offline'))]
  ])('keeps %s in the built-in reader', async (_name, lookup) => {
    mocks.getBook.mockImplementation(lookup);
    useReaderLaunch().launchReader('book-1', 2);

    await vi.waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith({ path: '/reader/book-1', query: { section: '2' } })
    );
    expect(mocks.openExternally).not.toHaveBeenCalled();
  });

  it('does not look the book up when PDFs use the built-in reader', () => {
    mocks.opensPdfExternally = false;
    useReaderLaunch().launchReader('book-1');

    expect(mocks.push).toHaveBeenCalledWith({ path: '/reader/book-1' });
    expect(mocks.getBook).not.toHaveBeenCalled();
  });
});

describe('useReaderLaunch onReaderLinkClick', () => {
  let openSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isWebRuntime.mockReturnValue(true);
    mocks.getReaderLaunchMode.mockReturnValue('new-reader');
    mocks.openDesktopReader = undefined;
    openSpy = vi.spyOn(window, 'open').mockReturnValue({} as Window);
  });

  function clickEvent(init: MouseEventInit = {}): MouseEvent {
    return new MouseEvent('click', { button: 0, cancelable: true, ...init });
  }

  it('runs the launch preference and suppresses the default on a plain click', () => {
    const { onReaderLinkClick } = useReaderLaunch();
    const event = clickEvent();

    onReaderLinkClick(event, 'book-1');

    expect(event.defaultPrevented).toBe(true);
    expect(openSpy).toHaveBeenCalledWith('/reader/book-1', '_blank', 'noopener,noreferrer');
  });

  it.each([
    ['metaKey', { metaKey: true }],
    ['ctrlKey', { ctrlKey: true }],
    ['shiftKey', { shiftKey: true }],
    ['altKey', { altKey: true }]
  ])('leaves a %s-modified click to the browser default', (_label, mod) => {
    const { onReaderLinkClick } = useReaderLaunch();
    const event = clickEvent(mod);

    onReaderLinkClick(event, 'book-1');

    expect(event.defaultPrevented).toBe(false);
    expect(openSpy).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('leaves a non-primary button to the browser default', () => {
    const { onReaderLinkClick } = useReaderLaunch();
    const event = clickEvent({ button: 1 });

    onReaderLinkClick(event, 'book-1');

    expect(event.defaultPrevented).toBe(false);
    expect(openSpy).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });
});

vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => ({ openReader: mocks.openDesktopReader }) }));
