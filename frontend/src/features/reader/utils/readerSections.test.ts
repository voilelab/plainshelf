import { describe, expect, it } from 'vitest';
import type { ReaderSection } from '@/types/book';
import { chapterTicks, findSectionIndexByOffset } from './readerSections';

function sections(...ends: number[]): ReaderSection[] {
  return ends.map((endOffset, index) => ({
    index,
    startOffset: index === 0 ? 0 : ends[index - 1],
    endOffset,
    title: '',
    text: ''
  }));
}

describe('findSectionIndexByOffset', () => {
  it.each([
    [0, 0],
    [9, 0],
    [10, 1],
    [29, 1],
    [30, 2],
    [40, 2]
  ])('offset %i is in chapter %i', (offset, index) => {
    expect(findSectionIndexByOffset(sections(10, 30, 40), offset)).toBe(index);
  });

  it('answers the first chapter when there is none', () => {
    expect(findSectionIndexByOffset([], 5)).toBe(0);
  });
});

describe('chapterTicks', () => {
  it('marks where each chapter after the first begins', () => {
    expect(chapterTicks(sections(25, 50, 100), 100)).toEqual([0.25, 0.5]);
  });

  it('marks nothing in a book without chapters', () => {
    expect(chapterTicks(sections(100), 100)).toEqual([]);
    expect(chapterTicks([], 0)).toEqual([]);
  });

  it('keeps ticks apart when chapters are many', () => {
    const many = sections(...Array.from({ length: 2000 }, (_, index) => index + 1));
    const ticks = chapterTicks(many, 2000);
    expect(ticks.length).toBeGreaterThan(20);
    expect(ticks.slice(1).every((tick, index) => tick - ticks[index] >= 0.015)).toBe(true);
  });
});
