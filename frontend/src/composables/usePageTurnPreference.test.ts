/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setAnimatePageTurns, usePageTurnPreference } from './usePageTurnPreference';

describe('usePageTurnPreference', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('animates page turns when nothing is stored', async () => {
    vi.resetModules();
    const fresh = await import('./usePageTurnPreference');

    expect(fresh.usePageTurnPreference().animatePageTurns.value).toBe(true);
  });

  it('persists the choice to localStorage and reads it back', () => {
    setAnimatePageTurns(false);

    expect(usePageTurnPreference().animatePageTurns.value).toBe(false);
    expect(window.localStorage.getItem('reader-page-turn-animation')).toBe('false');

    setAnimatePageTurns(true);
    expect(usePageTurnPreference().animatePageTurns.value).toBe(true);
    expect(window.localStorage.getItem('reader-page-turn-animation')).toBe('true');
  });
});
