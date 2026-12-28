// @vitest-environment jsdom
import { effectScope, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let systemThemeChanged: (event: { matches: boolean }) => void;

async function load(systemDark: boolean) {
  vi.resetModules();
  window.localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: systemDark,
    addEventListener: (_type: string, listener: typeof systemThemeChanged) => {
      systemThemeChanged = listener;
    }
  }));
  const { screenBackdrop, useScreenBackdrop } = await import('./useScreenBackdrop');
  const { useAppTheme } = await import('./useAppTheme');
  return { screenBackdrop, useScreenBackdrop, setTheme: useAppTheme().setTheme };
}

beforeEach(() => vi.unstubAllGlobals());

describe('screenBackdrop', () => {
  it('follows the system theme until the app theme is chosen', async () => {
    const { screenBackdrop, setTheme } = await load(true);
    expect(screenBackdrop.value).toBe('dark');
    systemThemeChanged({ matches: false });
    expect(screenBackdrop.value).toBe('light');
    setTheme('dark');
    expect(screenBackdrop.value).toBe('dark');
  });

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

  it('returns to the layout around a page when the page closes', async () => {
    const { screenBackdrop, useScreenBackdrop, setTheme } = await load(false);
    setTheme('dark');
    effectScope().run(() => useScreenBackdrop(() => 'light'));
    const page = effectScope();
    page.run(() => useScreenBackdrop(() => 'dark'));
    expect(screenBackdrop.value).toBe('dark');
    page.stop();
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
