// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { rememberedPdfPageCount, rememberPdfPageCount } from './pdfPageCounts';

beforeEach(() => window.localStorage.clear());

describe('pdf page counts', () => {
  it('remembers a count per book and source', () => {
    rememberPdfPageCount('book', 'a', 12);
    rememberPdfPageCount('book', 'b', 3);
    expect(rememberedPdfPageCount('book', 'a')).toBe(12);
    expect(rememberedPdfPageCount('book', 'b')).toBe(3);
    expect(rememberedPdfPageCount('other', 'a')).toBeNull();
  });

  it('ignores a corrupt stored value', () => {
    window.localStorage.setItem('plainshelf.pdf.pageCounts', '{oops');
    expect(rememberedPdfPageCount('book', 'a')).toBeNull();
    window.localStorage.setItem('plainshelf.pdf.pageCounts', '{"book/a":"12"}');
    expect(rememberedPdfPageCount('book', 'a')).toBeNull();
    rememberPdfPageCount('book', 'a', 5);
    expect(rememberedPdfPageCount('book', 'a')).toBe(5);
  });

  it('forgets the least recently opened books beyond its limit', () => {
    for (let i = 0; i < 501; i += 1) rememberPdfPageCount(`book-${i}`, 's', i + 1);
    rememberPdfPageCount('book-1', 's', 2);
    rememberPdfPageCount('book-501', 's', 9);
    expect(rememberedPdfPageCount('book-0', 's')).toBeNull();
    expect(rememberedPdfPageCount('book-2', 's')).toBeNull();
    expect(rememberedPdfPageCount('book-1', 's')).toBe(2);
    expect(rememberedPdfPageCount('book-501', 's')).toBe(9);
  });
});
