// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadState } from '@/types/book';
import BookDownloadBadge from './BookDownloadBadge.vue';
import { mount } from '#testing/mount';

const platform = vi.hoisted(() => ({ readingNeedsDownload: true }));
vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => platform }));

beforeEach(() => {
  platform.readingNeedsDownload = true;
});


function mountBadge(state?: DownloadState): HTMLElement {
  return mount(BookDownloadBadge, { props: { state } }).host;
}

describe('BookDownloadBadge', () => {
  it('labels each state with distinct text, not colour alone', () => {
    const labels = (['not_downloaded', 'downloaded', 'update_available'] as const).map((state) => {
      const badge = mountBadge(state).querySelector('.book-download-badge');
      return badge?.querySelector('.book-download-text')?.textContent?.trim();
    });

    expect(labels).toEqual(['Not downloaded', 'Downloaded', 'Update available']);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('hides the not-downloaded state where reading needs no download', () => {
    platform.readingNeedsDownload = false;

    expect(mountBadge('not_downloaded').querySelector('.book-download-badge')).toBeNull();
    expect(mountBadge('downloaded').querySelector('.book-download-text')?.textContent?.trim()).toBe('Downloaded');
  });
});
