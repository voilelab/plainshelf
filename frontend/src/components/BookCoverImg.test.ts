// @vitest-environment jsdom
import { nextTick } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';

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
});
