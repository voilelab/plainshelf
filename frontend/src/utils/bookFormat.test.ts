import { describe, expect, it } from 'vitest';
import { resolveReadingFormat } from './bookFormat';

describe('resolveReadingFormat', () => {
  it('follows the source format, pdf and epub included', () => {
    for (const format of ['txt', 'md', 'images', 'pdf', 'epub']) {
      expect(resolveReadingFormat(format, 'txt')).toBe(format);
    }
  });

  it('falls back to the book format, then to txt', () => {
    expect(resolveReadingFormat(undefined, 'pdf')).toBe('pdf');
    expect(resolveReadingFormat('mobi', 'md')).toBe('md');
    expect(resolveReadingFormat(undefined, 'mobi')).toBe('txt');
    expect(resolveReadingFormat(undefined, undefined)).toBe('txt');
  });
});
