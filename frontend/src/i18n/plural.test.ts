import { afterEach, describe, expect, it } from 'vitest';
import { setLocale, t } from '@/i18n';

afterEach(() => {
  setLocale('en');
});

describe('plural messages', () => {
  it('uses the singular for a count of one in English', () => {
    expect(t('bookCollection.booksCount', { count: 1 })).toBe('1 book');
    expect(t('bookCollection.booksCount', { count: 2 })).toBe('2 books');
    expect(t('bookCollection.booksCount', { count: 0 })).toBe('0 books');
  });

  it('reads a plain zh-Hant string for a message English pluralizes', () => {
    setLocale('zh-Hant');

    expect(t('bookCollection.booksCount', { count: 1 })).toBe('1 本書');
  });

  it('falls back to the plural form without a numeric count', () => {
    expect(t('bookCollection.booksCount')).toBe('{count} books');
  });
});
