// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { getStoredBooksViewMode, setStoredBooksViewMode } from './booksViewMode';

beforeEach(() => {
  window.localStorage.clear();
});

describe('getStoredBooksViewMode', () => {
  it('returns card when nothing is stored', () => {
    expect(getStoredBooksViewMode()).toBe('card');
    expect(getStoredBooksViewMode('series')).toBe('card');
  });

  it('returns list when list is stored', () => {
    setStoredBooksViewMode('list');
    expect(getStoredBooksViewMode()).toBe('list');
  });

  it('returns title when title is stored under a page key', () => {
    setStoredBooksViewMode('title', 'read-history');
    expect(getStoredBooksViewMode('read-history')).toBe('title');
    expect(getStoredBooksViewMode()).toBe('card');
  });

  it('returns card for an unknown stored value', () => {
    window.localStorage.setItem('plainshelf.books.viewMode', 'grid');
    expect(getStoredBooksViewMode()).toBe('card');
  });
});
