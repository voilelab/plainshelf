// @vitest-environment jsdom
import { createApp, h, ref, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IMAGE_RESERVE_PX } from '@/features/reader/utils/estimateBlockHeight';

vi.mock('@/composables/useAssetSrc', () => ({
  useAssetSrc: () => ({ src: ref(''), failed: ref(false), handleError: () => {} })
}));

import ReaderAssetImage from './ReaderAssetImage.vue';

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

describe('ReaderAssetImage', () => {
  it('reserves IMAGE_RESERVE_PX while the image is loading', () => {
    host = document.createElement('div');
    document.body.append(host);
    app = createApp({
      setup: () => () =>
        h(ReaderAssetImage, { bookId: 'b', sourceId: 's', name: 'x.png', alt: '' })
    });
    app.mount(host);

    const placeholder = host.querySelector<HTMLElement>('.reader-md-image-placeholder');
    expect(placeholder?.style.minHeight).toBe(`${IMAGE_RESERVE_PX}px`);
  });
});
