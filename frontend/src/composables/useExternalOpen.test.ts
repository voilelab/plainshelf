// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlatformCapabilities } from '@/providers/platformCapabilities';

const mocks = vi.hoisted(() => ({ platform: {} as Record<string, unknown> }));

vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => mocks.platform }));

import { setLocale } from '@/i18n';
import { useEpubOpenPreference, usePdfOpenPreference } from './useFileOpenPreferences';
import { useExternalOpen } from './useExternalOpen';
import { useToasts } from './useToasts';

const { toasts, dismissToast } = useToasts();
const { setPdfOpenMode } = usePdfOpenPreference();
const { setEpubOpenMode } = useEpubOpenPreference();

function usePlatform(platform: PlatformCapabilities): void {
  mocks.platform = platform as Record<string, unknown>;
}

beforeEach(() => {
  setLocale('en');
  setPdfOpenMode('built-in');
  setEpubOpenMode('default-app');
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
    expect(useExternalOpen().opensPdfExternally.value).toBe(false);
  });

  it('keeps EPUB originals in the app only when chosen and the app can show them', () => {
    usePlatform({ openSourceExternally: vi.fn(), viewsEpubOriginals: true });
    expect(useExternalOpen().opensEpubExternally.value).toBe(true);

    setEpubOpenMode('built-in');
    expect(useExternalOpen().opensEpubExternally.value).toBe(false);

    usePlatform({ openSourceExternally: vi.fn() });
    expect(useExternalOpen().opensEpubExternally.value).toBe(true);

    setEpubOpenMode('default-app');
    usePlatform({ viewsEpubOriginals: true });
    expect(useExternalOpen().opensEpubExternally.value).toBe(false);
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
