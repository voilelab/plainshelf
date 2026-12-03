// @vitest-environment jsdom
import { createApp, h } from 'vue';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/composables/useCoverSrc', () => ({
  useCoverSrc: () => ({ src: 'cover.png', handleError: vi.fn() })
}));

import BookCoverImg from './BookCoverImg.vue';

describe('BookCoverImg', () => {
  it('is not a drag source of its own', () => {
    const host = document.createElement('div');
    const app = createApp({ render: () => h(BookCoverImg, { bookId: 'b1', alt: 'Book' }) });
    app.mount(host);
    expect(host.querySelector('img')?.getAttribute('draggable'), 'cover img would carry image data into book drags').toBe('false');
    app.unmount();
  });
});
