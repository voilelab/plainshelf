import { describe, expect, it } from 'vitest';
import vectors from './readingPosition.vectors.json';
import {
  measureReadingBlocks,
  offsetAtScroll,
  scrollAtOffset,
  withReadingAnchors,
  type MeasuredReadingBlocks
} from './readingPosition';

interface ReadingPositionVector {
  kind: 'save' | 'restore';
  chars: number[];
  heights: number[];
  scrollTop: number;
  offset: number;
}

function prefixes(values: number[]): number[] {
  return values.map((_unused, i) => values.slice(0, i).reduce((sum, value) => sum + value, 0));
}

function layout(chars: number[], heights: number[]): MeasuredReadingBlocks {
  const charStarts = prefixes(chars);
  const tops = prefixes(heights);
  return {
    blocks: charStarts.map((charStart, i) => ({ charStart, top: tops[i] })),
    length: chars.reduce((sum, value) => sum + value, 0),
    bottom: heights.reduce((sum, value) => sum + value, 0)
  };
}

const cases = vectors as ReadingPositionVector[];

describe('readingPosition matches the Lean model', () => {
  it('covers every layout the model samples', () => {
    expect(cases.length).toBe(188);
  });

  it.each(cases)('$kind on $heights at scrollTop $scrollTop / offset $offset', (vector) => {
    const measured = layout(vector.chars, vector.heights);
    if (vector.kind === 'save') {
      expect(offsetAtScroll(measured, vector.scrollTop)).toBe(vector.offset);
    } else {
      expect(scrollAtOffset(measured, vector.offset)).toBe(vector.scrollTop);
    }
  });
});

describe('measureReadingBlocks character spans', () => {
  function charStarts(weights: number[], length: number): number[] | undefined {
    return measureReadingBlocks(weights, weights.map((_unused, i) => i * 10), weights.length * 10, length)
      ?.blocks.map((block) => block.charStart);
  }

  it('splits the section in proportion to block weights', () => {
    expect(charStarts([1, 1, 2], 400)).toEqual([0, 100, 200]);
  });

  it('keeps every block at least one character wide', () => {
    expect(charStarts([1000, 1, 1, 1], 4)).toEqual([0, 1, 2, 3]);
    expect(charStarts([0, Number.NaN, 5], 10)).toEqual([0, 1, 2]);
  });

  it('gives up when the section is shorter than its block count', () => {
    expect(charStarts([1, 1, 1], 2)).toBeUndefined();
    expect(charStarts([], 10)).toBeUndefined();
  });
});

describe('measureReadingBlocks', () => {
  it('counts the space above the first block as part of it', () => {
    expect(measureReadingBlocks([1, 1], [24, 124], 224, 10)?.blocks).toEqual([
      { charStart: 0, top: 0 },
      { charStart: 5, top: 124 }
    ]);
  });

  it('rejects a layout with an empty or reversed block', () => {
    expect(measureReadingBlocks([1, 1], [0, 0], 100, 10)).toBeNull();
    expect(measureReadingBlocks([1, 1], [0, 50], 50, 10)).toBeNull();
  });

  it('clamps positions outside the section', () => {
    const measured = layout([10, 10], [100, 100]);
    expect(offsetAtScroll(measured, 5000)).toBe(20);
    expect(scrollAtOffset(measured, -3)).toBe(0);
    expect(scrollAtOffset(measured, 99)).toBe(200);
  });
});

describe('withReadingAnchors', () => {
  const text = layout([1000], [1500]);
  const figure = { charStart: 400, charEnd: 410, top: 300, bottom: 1000 };

  it('advances only through the illustration span while scrolling over it', () => {
    const measured = withReadingAnchors(text, [figure]);
    expect(offsetAtScroll(measured, 300)).toBe(400);
    expect(offsetAtScroll(measured, 650)).toBe(405);
    expect(offsetAtScroll(measured, 1000)).toBe(410);
  });

  it('round-trips an offset after the illustration', () => {
    const measured = withReadingAnchors(text, [figure]);
    const scrollTop = scrollAtOffset(measured, 700);
    expect(scrollTop).toBeGreaterThanOrEqual(1000);
    expect(Math.abs(offsetAtScroll(measured, scrollTop) - 700)).toBeLessThanOrEqual(1);
  });

  it('keeps block starts over anchors that contradict them', () => {
    const blocks = layout([500, 500], [750, 750]);
    const measured = withReadingAnchors(blocks, [
      { charStart: 600, charEnd: 610, top: 100, bottom: 200 },
      { charStart: 800, charEnd: 810, top: 900, bottom: 1200 }
    ]);
    expect(measured.blocks).toEqual([
      { charStart: 0, top: 0 },
      { charStart: 500, top: 750 },
      { charStart: 800, top: 900 },
      { charStart: 810, top: 1200 }
    ]);
  });

  it('ignores anchors at or past the section end', () => {
    const measured = withReadingAnchors(text, [{ charStart: 990, charEnd: 1000, top: 1400, bottom: 1500 }]);
    expect(measured.blocks).toEqual([{ charStart: 0, top: 0 }, { charStart: 990, top: 1400 }]);
  });

  it('ignores an anchor with no height or a non-numeric span', () => {
    const measured = withReadingAnchors(text, [
      { charStart: Number.NaN, charEnd: Number.NaN, top: 300, bottom: 1000 }
    ]);
    expect(measured).toBe(text);
  });
});
