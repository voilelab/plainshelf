// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  back: null as null | ((event: { canGoBack: boolean }) => void),
  exitApp: vi.fn(),
  handleBack: vi.fn()
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (_event: string, handler: (event: { canGoBack: boolean }) => void) => void (h.back = handler),
    exitApp: h.exitApp
  }
}));
vi.mock('@/composables/useBackHandler', () => ({ handleBack: h.handleBack }));

import { installBackButton } from './backButton';

const historyBack = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);

beforeEach(() => installBackButton());
afterEach(() => {
  h.exitApp.mockReset();
  h.handleBack.mockReset();
  historyBack.mockClear();
});

describe('Android back button', () => {
  it.each([
    ['stays on the page when something open took it', true, true, 0, 0],
    ['goes to the previous page', false, true, 1, 0],
    ['closes the app without a previous page', false, false, 0, 1]
  ])('%s', (_case, handled, canGoBack, wentBack, exited) => {
    h.handleBack.mockReturnValue(handled);
    h.back!({ canGoBack });
    expect(historyBack).toHaveBeenCalledTimes(wentBack);
    expect(h.exitApp).toHaveBeenCalledTimes(exited);
  });
});
