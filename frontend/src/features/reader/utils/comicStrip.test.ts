import { describe, expect, it } from 'vitest';
import { stripOffsets, stripPageAt, stripWidth, stripWindow } from './comicStrip';

describe('comicStrip', () => {
  it('fills a phone, stops at 800 pixels in a wide window, and scales with zoom', () => {
    expect(stripWidth(390, 100)).toBe(390);
    expect(stripWidth(1280, 100)).toBe(800);
    expect(stripWidth(1280, 150)).toBe(1200);
    expect(stripWidth(390, 50)).toBe(195);
  });

  it('stacks whole-pixel pages without gaps and never collapses one', () => {
    const ratios = [1.501, 0.0001, 2];
    expect(stripOffsets(3, 333, (index) => ratios[index])).toEqual([0, 500, 501, 1167]);
  });

  it('finds the page at a position and clamps outside the strip', () => {
    const offsets = [0, 100, 300, 350];
    expect([-10, 0, 99, 100, 299, 300, 350, 999].map((y) => stripPageAt(offsets, y))).toEqual([0, 0, 0, 1, 1, 2, 2, 2]);
    expect(stripPageAt([0], 0)).toBe(0);
  });

  it('covers the visible pages plus two on either side, whatever the page count', () => {
    const offsets = stripOffsets(1000, 100, () => 1);
    expect(stripWindow(offsets, 5050, 200)).toEqual([48, 49, 50, 51, 52, 53, 54]);
    expect(stripWindow(offsets, 0, 200)).toEqual([0, 1, 2, 3, 4]);
    expect(stripWindow(offsets, 99_800, 200)).toEqual([996, 997, 998, 999]);
    expect(stripWindow([0], 0, 200)).toEqual([]);
  });
});
