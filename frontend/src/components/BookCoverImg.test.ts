// @vitest-environment jsdom
import { nextTick } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { mount } from '../../testing/mount';

vi.mock('@/providers', () => ({ getBookshelfProvider: () => ({}) }));
vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => ({}) }));

import BookCoverImg from './BookCoverImg.vue';

const COVER = 'https://example.test/cover.jpg';

function jacket(props: Record<string, unknown>) {
  const { host } = mount(BookCoverImg, { props: { bookId: 'b1', alt: 'Book', ...props } });
  return {
    host,
    title: () => host.querySelector('.book-jacket-title')?.textContent,
    volume: () => host.querySelector('.book-jacket-volume')?.textContent
  };
}

describe('BookCoverImg', () => {
  it('is not a drag source of its own', () => {
    const { host } = jacket({ coverUrl: COVER });
    expect(host.querySelector('img')?.getAttribute('draggable'), 'cover img would carry image data into book drags').toBe('false');
    expect(host.querySelector('.book-jacket')).toBeNull();
  });

  it('prints the title on a jacket when there is no cover', () => {
    const { host, title, volume } = jacket({ alt: '銀河鐵道之夜' });
    expect(host.querySelector('img')).toBeNull();
    expect(title()).toBe('銀河鐵道之夜');
    expect(volume()).toBeUndefined();
  });

  it('swaps a cover that fails to load for the jacket', async () => {
    const { host, title } = jacket({ coverUrl: COVER });
    host.querySelector('img')?.dispatchEvent(new Event('error'));
    await nextTick();
    expect(host.querySelector('img')).toBeNull();
    expect(title()).toBe('Book');
  });

  it('keeps the volume apart from a title long enough to be cut', () => {
    const name = '很長的書名'.repeat(12);
    const { host, title, volume } = jacket({ alt: `${name} 第12卷`, seriesIndex: 12 });
    expect(title()).toBe(name);
    expect(volume()).toBe('第12卷');
    expect(host.querySelector('.book-jacket')?.getAttribute('aria-label')).toBe(`${name} 第12卷`);
  });

  it('tells same-titled volumes apart by their series number', () => {
    expect(jacket({ alt: 'Saga', seriesIndex: 1 }).volume()).toBe('#1');
    expect(jacket({ alt: 'Saga', seriesIndex: 1.5 }).volume()).toBe('#1.5');
  });

  it('stays out of the accessibility tree when the cover is decorative', () => {
    const { host, title } = jacket({ alt: '' });
    expect(host.querySelector('.book-jacket')?.getAttribute('aria-hidden')).toBe('true');
    expect(title()).toBeUndefined();
  });
});
