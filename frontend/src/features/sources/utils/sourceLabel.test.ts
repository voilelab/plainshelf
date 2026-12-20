import { describe, expect, it } from 'vitest';
import { sourceCreatedLabel, sourceLabel } from './sourceLabel';
import type { SourceMeta } from '@/types/source';

const source: SourceMeta = {
  id: '20261216-022252',
  created_at: '2026-12-16T02:22:52Z',
  comment: '',
  md5_hash: 'abcdef0123456789',
  format: 'md'
};

describe('sourceLabel', () => {
  it('names a source by format and creation time instead of its id', () => {
    const label = sourceLabel(source, source.id);

    expect(label).toBe(`MD · ${new Date(source.created_at).toLocaleString()}`);
    expect(label).not.toContain(source.id);
    expect(label).not.toContain(source.md5_hash.slice(0, 8));
  });

  it('falls back to the id when the creation time is unreadable', () => {
    expect(sourceLabel({ ...source, created_at: '' }, source.id)).toBe(`MD · ${source.id}`);
  });

  it('falls back to the given id when the source is not loaded', () => {
    expect(sourceLabel(undefined, 'abc')).toBe('abc');
  });

  it('renders an invalid timestamp as empty', () => {
    expect(sourceCreatedLabel('not a date')).toBe('');
  });
});
