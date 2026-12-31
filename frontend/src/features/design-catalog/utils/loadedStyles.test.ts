// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import '@/styles.css';
import css from '@/styles.css?raw';
import { loadedColorTokens, loadedFontSizes } from './loadedStyles';

const NOT_COLORS = /^--(content-backdrop-image-max|font|shadow$|z|motion|ease|safe-area)(-|$)|^--mobile-tab-bar-height$/;

let extra: HTMLStyleElement | null = null;

function addStyles(css: string): void {
  extra = document.createElement('style');
  extra.textContent = css;
  document.head.append(extra);
}

afterEach(() => {
  extra?.remove();
  extra = null;
});

it('lists every color token styles.css defines', () => {
  const defined = new Set([...css.matchAll(/^\s*(--[\w-]+):/gm)].map(([, name]) => name));
  const colors = [...defined].filter((name) => !NOT_COLORS.test(name));

  expect(loadedColorTokens().map(({ name }) => name).sort()).toEqual(colors.sort());
});

it('picks up a new token and paints bare channels as a color', () => {
  addStyles(':root { --added: #123456; --added-rgb: 1 2 3; } .badge { --local: #123456; }');

  const added = loadedColorTokens().filter(({ name }) => /^--(added|local)/.test(name));

  expect(added).toEqual([
    { name: '--added', paint: 'var(--added)' },
    { name: '--added-rgb', paint: 'rgb(var(--added-rgb))' }
  ]);
});

it('lists each loaded pixel font size once, smallest first', () => {
  addStyles('.a { font-size: 9px; } @media (min-width: 1px) { .b { font-size: 101px; } } .c { font-size: 9px; }');

  const sizes = loadedFontSizes();

  expect(sizes[0]).toBe('9px');
  expect(sizes.at(-1)).toBe('101px');
  expect(new Set(sizes).size).toBe(sizes.length);
});
