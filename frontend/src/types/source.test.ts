import { describe, expect, it } from 'vitest';
import { isArchiveFormat, isFileFormat, isPagedFormat, isReadableFormat, isSourceFormat } from './source';

describe('source formats', () => {
  it('accepts cbz as a stored original that is not read directly', () => {
    expect(isSourceFormat('cbz')).toBe(true);
    expect(isFileFormat('cbz')).toBe(true);
    expect(isArchiveFormat('cbz')).toBe(true);
    expect(isPagedFormat('cbz')).toBe(false);
  });

  it('keeps pdf readable and epub archived', () => {
    expect(isArchiveFormat('pdf')).toBe(false);
    expect(isFileFormat('pdf')).toBe(true);
    expect(isArchiveFormat('epub')).toBe(true);
  });

  it('accepts file as a stored original that is neither archived nor readable', () => {
    expect(isSourceFormat('file')).toBe(true);
    expect(isFileFormat('file')).toBe(true);
    expect(isArchiveFormat('file')).toBe(false);
    expect(isPagedFormat('file')).toBe(false);
    expect(['pdf', 'md', undefined, 'file', 'epub'].map(isReadableFormat)).toEqual([true, true, true, false, false]);
  });

  it('rejects unknown formats', () => {
    expect(isSourceFormat('mobi')).toBe(false);
    expect(isFileFormat('images')).toBe(false);
    expect(isArchiveFormat(undefined)).toBe(false);
  });
});
