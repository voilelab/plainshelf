// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadState } from '@/types/book';
import BookDownloadBadge from './BookDownloadBadge.vue';
import { mount } from '#testing/mount';

const runtime = vi.hoisted(() => ({ mobile: true }));
vi.mock('@/providers/runtime', () => ({ isMobileRuntime: () => runtime.mobile }));

beforeEach(() => {
  runtime.mobile = true;
});


function mountBadge(state?: DownloadState): HTMLElement {
  return mount(BookDownloadBadge, { props: { state } }).host;
}

describe('BookDownloadBadge', () => {
  it('renders nothing when the book carries no download state', () => {
    expect(mountBadge(undefined).querySelector('.book-download-badge')).toBeNull();
  });

  it('labels each state with distinct text, not colour alone', () => {
    const labels = (['not_downloaded', 'downloaded', 'update_available'] as const).map((state) => {
      const badge = mountBadge(state).querySelector('.book-download-badge');
      return badge?.querySelector('.book-download-text')?.textContent?.trim();
    });

    expect(labels).toEqual(['Not downloaded', 'Downloaded', 'Update available']);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('hides the not-downloaded state outside the Android app', () => {
    runtime.mobile = false;

    expect(mountBadge('not_downloaded').querySelector('.book-download-badge')).toBeNull();
    expect(mountBadge('downloaded').querySelector('.book-download-text')?.textContent?.trim()).toBe('Downloaded');
  });

  it('exposes the raw state for styling and assertions', () => {
    const badge = mountBadge('failed').querySelector('.book-download-badge');
    expect(badge?.getAttribute('data-download-state')).toBe('failed');
    expect(badge?.classList.contains('is-failed')).toBe(true);
  });
});
