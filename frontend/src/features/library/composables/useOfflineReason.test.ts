import { beforeEach, expect, it, vi } from 'vitest';
import { useBookStore } from '@/composables/useBookStore';
import { useShelvesStore } from '@/composables/useShelvesStore';

const h = vi.hoisted(() => ({ mobile: true }));
vi.mock('@/providers/runtime', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/providers/runtime')>(),
  isMobileRuntime: () => h.mobile
}));
import { useOfflineReason } from './useOfflineReason';

const books = useBookStore();
const shelves = useShelvesStore();

function selectVirtualShelf(sourceUnreachable: boolean): void {
  shelves.shelves.value = [{ id: 'nas', name: 'NAS', kind: 'virtual', sourceUnreachable }];
  shelves.selectedShelfID.value = 'nas';
}

beforeEach(() => {
  h.mobile = true;
  books.downloadedOnly.value = false;
  books.error.value = '';
  selectVirtualShelf(false);
});

it('gives no reason while the source answers', () => {
  expect(useOfflineReason().offlineReason.value).toBeNull();
});

it('names an unreachable source on the phone only', () => {
  selectVirtualShelf(true);
  expect(useOfflineReason().offlineReason.value).toBe('sourceUnreachable');
  h.mobile = false;
  expect(useOfflineReason().offlineReason.value).toBeNull();
});

it('leaves a failed listing to its own error', () => {
  selectVirtualShelf(true);
  books.error.value = 'boom';
  expect(useOfflineReason().offlineReason.value).toBeNull();
});

it('prefers the downloaded-only listing, which shows fewer books', () => {
  selectVirtualShelf(true);
  books.downloadedOnly.value = true;
  expect(useOfflineReason().offlineReason.value).toBe('downloadedOnly');
});
