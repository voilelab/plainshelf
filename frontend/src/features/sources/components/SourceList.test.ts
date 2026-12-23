// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { SourceMeta } from '@/types/source';
import SourceList from './SourceList.vue';
import { mount } from '#testing/mount';

const source: SourceMeta = {
  id: '20261216-022252',
  created_at: '2026-12-16T02:22:52Z',
  comment: '',
  md5_hash: 'abcdef0123456789',
  format: 'md'
};

describe('SourceList', () => {
  it('names a source by when it was made, not by its id or hash', () => {
    const { host } = mount(SourceList, { props: { sources: [source], activeSourceId: source.id } });

    const item = host.querySelector('.source-item-content')?.textContent ?? '';
    expect(item).toContain(new Date(source.created_at).toLocaleString());
    expect(item).not.toContain(source.id);
    expect(item).not.toContain('md5');
    expect(host.querySelector('.source-item-top')?.getAttribute('title')).toBe(source.id);
  });
});
