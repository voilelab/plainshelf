// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { handleBack } from '@/composables/useBackHandler';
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
  await nextTick();
  return { leave };
}

const pressBack = handleBack;

function toastMessages(): string[] {
  return useToasts().toasts.value.map((toast) => toast.message);
}

beforeEach(() => {
  vi.useFakeTimers();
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

  it('removes its listener and toast on unmount', async () => {
    await mountReader();
    pressBack();

    app?.unmount();
    app = null;

    expect(pressBack()).toBe(false);
    expect(toastMessages()).toEqual([]);
  });
});
