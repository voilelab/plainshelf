import { computed } from 'vue';
import { useBookStore } from '@/composables/useBookStore';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';

type OfflineReason = 'downloadedOnly' | 'sourceUnreachable';

export function useOfflineReason() {
  const { downloadedOnly, error, shelfInitializing, shelfUnreachable } = useBookStore();
  const { selectedShelf } = useShelvesStore();

  const offlineReason = computed<OfflineReason | null>(() => {
    if (downloadedOnly.value) {
      return 'downloadedOnly';
    }
    if (!getPlatformCapabilities().readingNeedsDownload || error.value || shelfInitializing.value || shelfUnreachable.value) {
      return null;
    }
    return selectedShelf.value?.sourceUnreachable ? 'sourceUnreachable' : null;
  });

  return { offlineReason };
}
