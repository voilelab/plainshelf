// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { showStartupFailure } from './startupFailure';

afterEach(() => {
  vi.restoreAllMocks();
});

it('replaces the app root with the startup error and its message', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const root = document.createElement('div');
  root.textContent = 'stale';

  await showStartupFailure(root, new Error('Secure storage value could not be decrypted'));

  const alert = root.querySelector('[role="alert"]');
  expect(alert?.querySelector('h2')?.textContent).toBe('PlainShelf could not start');
  expect(alert?.querySelector('pre')?.textContent).toContain('Secure storage value could not be decrypted');
  expect(root.textContent).not.toContain('stale');
});
