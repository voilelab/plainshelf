import { useShelfCapabilities } from '@/composables/useShelfCapabilities';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { computed, ref } from 'vue';
import { ShelfScanInProgressError, ShelfScanRateLimitedError } from '@/api/shelves';
import { ApiError } from '@/api/client';
import { getBookshelfProvider } from '@/providers';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { useToasts } from '@/composables/useToasts';
import { t } from '@/i18n';

const lastSyncedAt = ref<number | null>(null);
const refreshing = ref(false);
const error = ref('');

export function useShelfRefresh() {
  const provider = getBookshelfProvider();
  const { showToast } = useToasts();
  const capability = useShelfCapabilities();
  const supported = capability.rescan;
  const tracksLastSynced = computed(() => capability.snapshotAt.value !== null);

  async function loadLastSyncedAt(): Promise<void> {
    lastSyncedAt.value = capability.snapshotAt.value;
  }

  async function refresh(): Promise<void> {
    if (!supported.value || refreshing.value) {
      return;
    }
    refreshing.value = true;
    error.value = '';
    try {
      const result = await provider.refreshShelf?.();
      const { fetchBooks } = useBookStore();
      const { fetchFolders } = useFolderStore();
      await Promise.all([fetchBooks(), fetchFolders()]);
      await useShelvesStore().fetchShelves();
      await loadLastSyncedAt();
      if (result) {
        showToast(
          t('library.scanFound', {
            books: t('library.scanBooks', { count: result.bookCount }),
            folders: t('library.scanFolders', { count: result.folderCount })
          })
        );
      }
    } catch (err) {
      if (err instanceof ShelfScanInProgressError) {
        showToast(t('library.scanInProgress'));
      } else if (err instanceof ShelfScanRateLimitedError) {
        showToast(t('library.scanRateLimited', { seconds: err.retryAfterSeconds }));
      } else {
        error.value = err instanceof Error ? err.message : t('library.refreshFailed');
        if (err instanceof ApiError && err.code === 'SOURCE_UNAUTHORIZED') {
          await useShelvesStore().fetchShelves();
        }
      }
    } finally {
      refreshing.value = false;
    }
  }

  return { supported, tracksLastSynced, lastSyncedAt, refreshing, error, loadLastSyncedAt, refresh };
}
