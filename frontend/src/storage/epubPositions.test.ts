// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { getEpubPosition, saveEpubPosition } from './epubPositions';

const shelf = vi.hoisted(() => ({ id: 'shelf-1' }));
vi.mock('@/api/client', () => ({ getActiveShelfID: () => shelf.id, getApiBase: () => '' }));

it('keeps a position per shelf, book and source', () => {
  saveEpubPosition('book', 'source', 'epubcfi(/6/2!/4)');
  expect(getEpubPosition('book', 'source')).toBe('epubcfi(/6/2!/4)');
  expect(getEpubPosition('book', 'other')).toBeNull();
  expect(getEpubPosition('other', 'source')).toBeNull();
  shelf.id = 'shelf-2';
  expect(getEpubPosition('book', 'source')).toBeNull();
});
