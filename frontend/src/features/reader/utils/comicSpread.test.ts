import { describe, expect, it } from 'vitest';
import { comicSpread } from './comicSpread';

function spreads(pageCount: number, firstPageAlone: boolean): number[][] {
  return Array.from({ length: pageCount }, (_, index) => comicSpread(index, pageCount, true, firstPageAlone));
}

describe('comicSpread', () => {
  it('pairs pages after a lone first page and leaves a lone last page', () => {
    expect(spreads(4, true)).toEqual([[0], [1, 2], [1, 2], [3]]);
  });

  it('pairs from the first page when it is not alone', () => {
    expect(spreads(5, false)).toEqual([[0, 1], [0, 1], [2, 3], [2, 3], [4]]);
  });

  it('shows one page when two pages are off', () => {
    expect(comicSpread(3, 8, false, true)).toEqual([3]);
  });

  it('stays inside the page list', () => {
    expect(comicSpread(9, 3, true, true)).toEqual([1, 2]);
    expect(comicSpread(-1, 3, true, false)).toEqual([0, 1]);
    expect(comicSpread(0, 0, true, false)).toEqual([]);
  });
});
