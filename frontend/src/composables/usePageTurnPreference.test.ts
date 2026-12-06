/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setAnimatePageTurns, setReadingMode, usePageTurnPreference } from './usePageTurnPreference';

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

describe('reading mode preference', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('scrolls when nothing is stored', async () => {
    vi.resetModules();
    const fresh = await import('./usePageTurnPreference');

    expect(fresh.usePageTurnPreference().readingMode.value).toBe('scroll');
  });

  it('reads back a stored pages mode', async () => {
    window.localStorage.setItem('reader-reading-mode', 'pages');
    vi.resetModules();
    const fresh = await import('./usePageTurnPreference');

    expect(fresh.usePageTurnPreference().readingMode.value).toBe('pages');
  });

  it('persists the choice to localStorage', () => {
    setReadingMode('pages');

    expect(usePageTurnPreference().readingMode.value).toBe('pages');
    expect(window.localStorage.getItem('reader-reading-mode')).toBe('pages');

    setReadingMode('scroll');
    expect(window.localStorage.getItem('reader-reading-mode')).toBe('scroll');
  });
});
