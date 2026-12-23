// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mobile = vi.hoisted(() => ({
  isMobileRuntime: vi.fn(() => true),
  addListener: vi.fn(),
  backHandler: null as null | (() => void),
  remove: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('@/providers/runtime', () => ({
  isMobileRuntime: mobile.isMobileRuntime
}));

vi.mock('@capacitor/app', () => ({
  App: { addListener: mobile.addListener }
}));

import { useToasts } from '@/composables/useToasts';
import { useReaderBackButton } from './useReaderBackButton';

let app: App | null = null;

async function mountReader(closeOpenModal: () => boolean = () => false) {
  const leave = vi.fn();
  const Reader = defineComponent({
    setup() {
      useReaderBackButton({ closeOpenModal, leave, confirmMessage: () => 'press again' });
      return () => h('main');
    }
  });
  app = createApp(Reader);
  app.mount(document.createElement('div'));
  await vi.dynamicImportSettled();
  await nextTick();
  return { leave };
}

function pressBack(): void {
  if (!mobile.backHandler) throw new Error('back handler not installed');
  mobile.backHandler();
}

function toastMessages(): string[] {
  return useToasts().toasts.value.map((toast) => toast.message);
}

beforeEach(() => {
  vi.useFakeTimers();
  mobile.isMobileRuntime.mockReturnValue(true);
  mobile.backHandler = null;
  mobile.remove.mockClear();
  mobile.addListener.mockReset();
  mobile.addListener.mockImplementation(async (_event: string, handler: () => void) => {
    mobile.backHandler = handler;
    return { remove: mobile.remove };
  });
});

afterEach(() => {
  app?.unmount();
  app = null;
  vi.useRealTimers();
});

describe('useReaderBackButton', () => {
  it('asks for a second back press before leaving', async () => {
    const { leave } = await mountReader();

    pressBack();
    expect(leave, 'a single back press, such as an edge swipe, must stay in the reader').not.toHaveBeenCalled();
    expect(toastMessages()).toEqual(['press again']);

    pressBack();
    expect(leave).toHaveBeenCalledTimes(1);
    expect(toastMessages()).toEqual([]);
  });

  it('resets the confirmation after two seconds', async () => {
    const { leave } = await mountReader();

    pressBack();
    vi.advanceTimersByTime(2_000);
    expect(toastMessages()).toEqual([]);

    pressBack();
    expect(leave).not.toHaveBeenCalled();
    expect(toastMessages()).toEqual(['press again']);
  });

  it('closes an open dialog instead of leaving', async () => {
    let modalOpen = true;
    const { leave } = await mountReader(() => {
      const wasOpen = modalOpen;
      modalOpen = false;
      return wasOpen;
    });

    pressBack();
    expect(leave).not.toHaveBeenCalled();
    expect(toastMessages()).toEqual([]);

    pressBack();
    pressBack();
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('installs no listener outside the mobile runtime', async () => {
    mobile.isMobileRuntime.mockReturnValue(false);
    await mountReader();

    expect(mobile.addListener).not.toHaveBeenCalled();
  });

  it('removes its listener and toast on unmount', async () => {
    await mountReader();
    pressBack();

    app?.unmount();
    app = null;

    expect(mobile.remove).toHaveBeenCalledTimes(1);
    expect(toastMessages()).toEqual([]);
  });
});
