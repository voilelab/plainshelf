// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';

const calls = vi.hoisted((): string[] => []);
const failure = vi.hoisted(() => ({ error: null as Error | null }));
const shown = vi.hoisted(() => vi.fn());

vi.mock('@/api/wailsBindings', () => ({ startWailsRuntime: () => calls.push('runtime') }));
vi.mock('@/storage/preferences', () => ({
  loadPreferences: async () => {
    calls.push('preferences');
  }
}));
vi.mock('./bootstrap', () => ({
  bootstrap: async () => {
    calls.push('bootstrap');
    if (failure.error) throw failure.error;
  }
}));
vi.mock('./startupFailure', () => ({ showStartupFailure: shown }));

beforeEach(() => {
  vi.resetModules();
  calls.length = 0;
  failure.error = null;
  shown.mockReset();
  document.body.innerHTML = '<div id="app"></div>';
});

it('starts the Wails runtime before anything else boots', async () => {
  await import('./main');

  await vi.waitFor(() => expect(calls).toEqual(['runtime', 'preferences', 'bootstrap']));
  expect(shown).not.toHaveBeenCalled();
});

it('shows the startup error when bootstrap rejects', async () => {
  failure.error = new Error('boom');

  await import('./main');

  await vi.waitFor(() => expect(shown).toHaveBeenCalledWith(document.getElementById('app'), failure.error));
});
