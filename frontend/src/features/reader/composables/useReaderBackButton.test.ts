// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { handleBack } from '@/composables/useBackHandler';
import { useToasts } from '@/composables/useToasts';
import { useReaderBackButton } from './useReaderBackButton';

let app: App | null = null;

async function mountReader(closeSearchHit: () => boolean = () => false, dialogOpen = ref(false)) {
  const leave = vi.fn();
  const Reader = defineComponent({
    setup() {
      useReaderBackButton({ closeSearchHit, dialogOpen: () => dialogOpen.value, leave, confirmMessage: () => 'press again' });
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

  it('closes a shown search result instead of leaving', async () => {
    let hitShown = true;
    const { leave } = await mountReader(() => {
      const wasOpen = hitShown;
      hitShown = false;
      return wasOpen;
    });

    pressBack();
    expect(leave).not.toHaveBeenCalled();
    expect(toastMessages()).toEqual([]);

    pressBack();
    pressBack();
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('asks again after a dialog was opened and closed in between', async () => {
    const dialogOpen = ref(false);
    const { leave } = await mountReader(undefined, dialogOpen);

    pressBack();
    dialogOpen.value = true;
    expect(toastMessages()).toEqual([]);
    dialogOpen.value = false;

    pressBack();
    expect(leave).not.toHaveBeenCalled();
    expect(toastMessages()).toEqual(['press again']);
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
