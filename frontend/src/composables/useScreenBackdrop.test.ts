// @vitest-environment jsdom
import { effectScope, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

async function load(systemDark: boolean) {
  vi.resetModules();
  window.localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: systemDark,
    addEventListener: () => {}
  }));
  const { screenBackdrop, useScreenBackdrop } = await import('./useScreenBackdrop');
  const { useAppTheme } = await import('./useAppTheme');
  return { screenBackdrop, useScreenBackdrop, setTheme: useAppTheme().setTheme };
}

beforeEach(() => vi.unstubAllGlobals());

describe('screenBackdrop', () => {
  it('follows an open page and returns to the app theme when it closes', async () => {
    const { screenBackdrop, useScreenBackdrop } = await load(false);
    const page = ref<'light' | 'dark'>('dark');
    const scope = effectScope();
    scope.run(() => useScreenBackdrop(() => page.value));
    expect(screenBackdrop.value).toBe('dark');
    page.value = 'light';
    expect(screenBackdrop.value).toBe('light');
    page.value = 'dark';
    scope.stop();
    expect(screenBackdrop.value).toBe('light');
  });

  it('keeps the next page when the previous one closes after it opened', async () => {
    const { screenBackdrop, useScreenBackdrop } = await load(false);
    const previous = effectScope();
    previous.run(() => useScreenBackdrop(() => 'light'));
    effectScope().run(() => useScreenBackdrop(() => 'dark'));
    previous.stop();
    expect(screenBackdrop.value).toBe('dark');
  });
});
