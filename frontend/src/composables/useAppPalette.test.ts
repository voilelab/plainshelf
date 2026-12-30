/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import '@/styles.css';
import { initAppPalette, parseAppPalette, useAppPalette } from './useAppPalette';
import { useAppTheme } from './useAppTheme';

const root = () => document.documentElement;
const token = (name: string, element: Element = root()) => getComputedStyle(element).getPropertyValue(name).trim();

describe('app palette', () => {
  beforeEach(() => {
    window.localStorage.clear();
    root().removeAttribute('data-theme');
    initAppPalette();
  });

  it('is beige when nothing valid is stored', () => {
    expect(parseAppPalette(null)).toBe('beige');
    expect(parseAppPalette('mint')).toBe('beige');
    expect(root().hasAttribute('data-palette')).toBe(false);
    expect(token('--bg')).toBe('#f6f3ee');
  });

  it('applies the palette read back from localStorage', () => {
    window.localStorage.setItem('app-palette', 'lavender');

    initAppPalette();

    expect(useAppPalette().palette.value).toBe('lavender');
    expect(token('--accent')).toBe('#6852bc');
  });

  it('stores a chosen palette and clears it when beige returns', () => {
    useAppPalette().setPalette('lavender');
    expect(window.localStorage.getItem('app-palette')).toBe('lavender');

    useAppPalette().setPalette('beige');
    expect(window.localStorage.getItem('app-palette')).toBeNull();
    expect(root().hasAttribute('data-palette')).toBe(false);
  });

  it('keeps the chosen theme and has its own dark colors', () => {
    useAppTheme().setTheme('dark');
    const beigeDark = token('--bg');

    useAppPalette().setPalette('lavender');

    expect(window.localStorage.getItem('app-theme')).toBe('dark');
    expect(token('--bg')).toBe('#13121a');
    expect(token('--bg')).not.toBe(beigeDark);
  });

  it('recolours the source editor in its light values under a dark theme', () => {
    const surface = document.createElement('div');
    surface.className = 'reading-surface';
    const editor = document.createElement('section');
    editor.className = 'source-editor-page';
    surface.append(editor);
    document.body.append(surface);
    useAppTheme().setTheme('dark');
    const beige = token('--sidebar-active-bg', editor);

    useAppPalette().setPalette('lavender');

    expect(token('--sidebar-active-bg', editor)).toBe('#ede9ff');
    expect(token('--sidebar-active-bg', editor)).not.toBe(beige);
    surface.remove();
  });

  it('leaves the reading surface alone', () => {
    const surface = document.createElement('div');
    surface.className = 'reading-surface';
    document.body.append(surface);
    const before = ['--bg', '--text', '--accent', '--reader-paper'].map((name) => token(name, surface));

    useAppPalette().setPalette('lavender');

    expect(['--bg', '--text', '--accent', '--reader-paper'].map((name) => token(name, surface))).toEqual(before);
    surface.remove();
  });
});
