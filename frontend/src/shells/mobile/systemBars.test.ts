// @vitest-environment jsdom
import { effectScope, nextTick } from 'vue';
import { expect, it, vi } from 'vitest';
import { useScreenBackdrop } from '@/composables/useScreenBackdrop';
import { installSystemBars } from './systemBars';

const setStyle = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@capacitor/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@capacitor/core')>()),
  SystemBars: { setStyle }
}));

it('draws light icons over a dark page and restores the app theme after it', async () => {
  installSystemBars();
  expect(setStyle).toHaveBeenLastCalledWith({ style: 'LIGHT' });

  const reader = effectScope();
  reader.run(() => useScreenBackdrop(() => 'dark'));
  await nextTick();
  expect(setStyle).toHaveBeenLastCalledWith({ style: 'DARK' });

  reader.stop();
  await nextTick();
  expect(setStyle).toHaveBeenLastCalledWith({ style: 'LIGHT' });
});
