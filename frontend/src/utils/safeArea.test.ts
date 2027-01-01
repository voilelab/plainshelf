// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { SAFE_AREA_PADDING } from './safeArea';

const root = document.documentElement;

afterEach(() => root.removeAttribute('style'));

describe('safe area collision padding', () => {
  it('reads the insets each time a menu opens', () => {
    root.style.setProperty('--safe-area-bottom', '48px');
    expect({ ...SAFE_AREA_PADDING }).toEqual({ top: 0, right: 0, bottom: 48, left: 0 });
    root.style.setProperty('--safe-area-bottom', '0px');
    root.style.setProperty('--safe-area-right', '32.5px');
    expect({ ...SAFE_AREA_PADDING }).toEqual({ top: 0, right: 32.5, bottom: 0, left: 0 });
  });
});
