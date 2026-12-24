import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bindWails, unbindWails } from '#testing/wailsRuntime';

const { openDesktopReaderMock } = vi.hoisted(() => ({
  openDesktopReaderMock: vi.fn()
}));

vi.mock('@/api/desktop', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/desktop')>();
  return {
    ...actual,
    openDesktopReader: openDesktopReaderMock
  };
});

vi.mock('@wailsio/runtime', () => import('#testing/wailsRuntime'));

import { createWailsPlatform } from './wailsBookshelfProvider';

describe('WailsPlatform.openReader', () => {
  beforeEach(() => {
    openDesktopReaderMock.mockReset();
  });

  it('passes the book and section to the launch', async () => {
    openDesktopReaderMock.mockResolvedValue(undefined);

    await createWailsPlatform().openReader!('book-1', 3);

    expect(openDesktopReaderMock).toHaveBeenCalledWith('book-1', 3);
  });

  it('rethrows the launch error unchanged', async () => {
    const launchError = new Error('PlainShelfReader is neither next to the desktop app nor on PATH');
    openDesktopReaderMock.mockRejectedValue(launchError);

    await expect(createWailsPlatform().openReader!('book-1')).rejects.toBe(launchError);
  });
});

it('hands the outcome of opening a file in the default program back', async () => {
  try {
    const OpenSourceExternally = vi.fn().mockResolvedValue({ code: 'NO_APP' });
    bindWails({ DesktopApp: { OpenSourceExternally } });
    vi.stubGlobal('window', { __PLAINSHELF_DESKTOP__: true });

    await expect(createWailsPlatform().openSourceExternally!('book-1', 'src')).resolves.toEqual({ code: 'NO_APP' });
    expect(OpenSourceExternally).toHaveBeenCalledWith(expect.anything(), 'book-1', 'src');
  } finally {
    vi.unstubAllGlobals();
    unbindWails();
  }
});

it('exposes virtual-shelf management only when the native bindings exist', async () => {
  try {
    vi.stubGlobal('window', { location: { search: '?desktop-shell-preview=1' } });
    const preview = createWailsPlatform();
    expect(preview.shelves?.listShelfDetails).toBeUndefined();
    expect(preview.shelves?.retryShelf).toBeUndefined();

    const ListShelfDetails = vi.fn().mockResolvedValue([]);
    const RetryShelf = vi.fn().mockResolvedValue(undefined);
    bindWails({ DesktopApp: { ListShelfDetails, RetryShelf } });
    vi.stubGlobal('window', { __PLAINSHELF_DESKTOP__: true });
    const native = createWailsPlatform();
    await expect(native.shelves?.listShelfDetails?.()).resolves.toEqual([]);
    await native.shelves?.retryShelf?.('remote');
    expect(ListShelfDetails).toHaveBeenCalledOnce();
    expect(RetryShelf).toHaveBeenCalledWith('remote');
  } finally {
    vi.unstubAllGlobals();
    unbindWails();
  }
});
