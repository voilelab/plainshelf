// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlatformCapabilities } from '@/providers/platformCapabilities';

const mocks = vi.hoisted(() => ({ platform: {} as Record<string, unknown> }));

vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => mocks.platform }));

import { setLocale } from '@/i18n';
import { usePdfOpenPreference } from './usePdfOpenPreference';
import { useExternalOpen } from './useExternalOpen';
import { useToasts } from './useToasts';

const { toasts, dismissToast } = useToasts();
const { setPdfOpenMode } = usePdfOpenPreference();

function usePlatform(platform: PlatformCapabilities): void {
  mocks.platform = platform as Record<string, unknown>;
}

beforeEach(() => {
  setLocale('en');
  setPdfOpenMode('built-in');
  [...toasts.value].forEach((toast) => dismissToast(toast.id));
  usePlatform({});
});

describe('useExternalOpen', () => {
  it('sends PDFs to the default program only when chosen and supported', () => {
    usePlatform({ openSourceExternally: vi.fn() });
    expect(useExternalOpen().opensPdfExternally.value).toBe(false);

    setPdfOpenMode('default-app');
    expect(useExternalOpen().opensPdfExternally.value).toBe(true);

    usePlatform({});
    expect(useExternalOpen().canOpenExternally.value).toBe(false);
    expect(useExternalOpen().opensPdfExternally.value).toBe(false);
  });

  it('says that outside progress is not recorded', async () => {
    const openSourceExternally = vi.fn().mockResolvedValue({});
    usePlatform({ openSourceExternally });

    await useExternalOpen().openExternally('book-1', 'src');

    expect(openSourceExternally).toHaveBeenCalledWith('book-1', 'src');
    expect(toasts.value.map((toast) => toast.message)).toEqual([expect.stringContaining('not recorded')]);
  });

  it.each([
    ['no program', () => Promise.resolve({ code: 'NO_APP' }), 'No program on this device'],
    ['a failed launch', () => Promise.resolve({ code: 'LAUNCH_FAILED' }), 'could not be started'],
    ['a failed read', () => Promise.reject(new Error('source offline')), 'source offline']
  ])('explains %s and offers the download', async (_name, open, message) => {
    const saveSourceToFile = vi.fn().mockResolvedValue(undefined);
    usePlatform({ openSourceExternally: open, saveSourceToFile });

    await useExternalOpen().openExternally('book-1', 'src');

    expect(toasts.value).toHaveLength(1);
    expect(toasts.value[0]).toMatchObject({ variant: 'danger', message: expect.stringContaining(message) });
    toasts.value[0].action?.run();
    expect(saveSourceToFile).toHaveBeenCalledWith('book-1', 'src');
  });

  it('says where the fallback download was saved', async () => {
    usePlatform({
      openSourceExternally: vi.fn().mockResolvedValue({ code: 'NO_APP' }),
      saveSourceToFile: vi.fn().mockResolvedValue('Documents/PlainShelf/Book.epub')
    });

    await useExternalOpen().openExternally('book-1', 'src');
    toasts.value[0].action?.run();

    await vi.waitFor(() =>
      expect(toasts.value.map((toast) => toast.message)).toContain('Exported to Documents/PlainShelf/Book.epub')
    );
  });

  it('asks for a connection without offering a download that would fail too', async () => {
    usePlatform({
      openSourceExternally: vi.fn().mockResolvedValue({ code: 'NEEDS_CONNECTION' }),
      saveSourceToFile: vi.fn()
    });

    await useExternalOpen().openExternally('book-1', 'src');

    expect(toasts.value).toHaveLength(1);
    expect(toasts.value[0]).toMatchObject({ variant: 'danger', message: expect.stringContaining('not on this device') });
    expect(toasts.value[0].action).toBeUndefined();
  });

  it('says when a read-only copy was opened', async () => {
    usePlatform({ openSourceExternally: vi.fn().mockResolvedValue({ read_only_copy: true }) });

    await useExternalOpen().openExternally('book-1', 'src');

    expect(toasts.value.map((toast) => toast.message)).toEqual([expect.stringContaining('read-only copy')]);
  });

  it('ignores a second press while the copy is being prepared', async () => {
    let finish = (_result: object): void => {};
    const openSourceExternally = vi.fn(() => new Promise<object>((resolve) => { finish = resolve; }));
    usePlatform({ openSourceExternally });
    const { openExternally, isOpeningExternally } = useExternalOpen();

    const first = openExternally('book-1', 'src');
    await openExternally('book-1', 'src');
    expect(openSourceExternally).toHaveBeenCalledTimes(1);
    expect(isOpeningExternally('book-1', 'src')).toBe(true);

    finish({});
    await first;
    expect(isOpeningExternally('book-1', 'src')).toBe(false);
  });
});
