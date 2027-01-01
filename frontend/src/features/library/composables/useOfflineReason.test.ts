import { beforeEach, expect, it, vi } from 'vitest';
import { useBookStore } from '@/composables/useBookStore';
import { useShelvesStore } from '@/composables/useShelvesStore';

const platform = vi.hoisted(() => ({ readingNeedsDownload: true }));
vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => platform }));
import { useOfflineReason } from './useOfflineReason';

const books = useBookStore();
const shelves = useShelvesStore();

function selectVirtualShelf(sourceUnreachable: boolean): void {
  shelves.shelves.value = [{ id: 'nas', name: 'NAS', kind: 'virtual', sourceUnreachable }];
  shelves.selectedShelfID.value = 'nas';
}

beforeEach(() => {
  platform.readingNeedsDownload = true;
  books.downloadedOnly.value = false;
  books.error.value = '';
  selectVirtualShelf(false);
});

it('names an unreachable source only where reading needs a download', () => {
  selectVirtualShelf(true);
  expect(useOfflineReason().offlineReason.value).toBe('sourceUnreachable');
  platform.readingNeedsDownload = false;
  expect(useOfflineReason().offlineReason.value).toBeNull();
});

it('prefers the downloaded-only listing, which shows fewer books', () => {
  selectVirtualShelf(true);
  books.downloadedOnly.value = true;
  expect(useOfflineReason().offlineReason.value).toBe('downloadedOnly');
});
