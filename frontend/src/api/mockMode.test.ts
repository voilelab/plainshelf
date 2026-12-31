import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('USE_MOCK_API', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('is on when development opts in', async () => {
    vi.stubEnv('VITE_USE_MOCK_API', 'true');
    expect((await import('./client')).USE_MOCK_API).toBe(true);
  });

  it('is off without the opt-in', async () => {
    vi.stubEnv('VITE_USE_MOCK_API', '');
    expect((await import('./client')).USE_MOCK_API).toBe(false);
  });

  it('refuses to start in production with the opt-in', async () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_USE_MOCK_API', 'true');
    await expect(import('./client')).rejects.toThrow('development-only');
  });
});
