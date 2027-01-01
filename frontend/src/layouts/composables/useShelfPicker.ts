import { computed, ref, watch } from 'vue';

import { useShelvesStore } from '@/composables/useShelvesStore';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import { getShell } from '@/platform/shell';
import { shelfOriginLabels } from '@/layouts/utils/shelfOrigin';
import type { ShelfPicker } from '@/types/shelfPicker';
import { t } from '@/i18n';

export type { ShelfPicker, ShelfPickerItem } from '@/types/shelfPicker';

export function useShelfPicker(options: {
  onServerShelfSelected: (shelfID: string) => Promise<void>;
}): ShelfPicker {
  const {
    shelves,
    loading: shelvesLoading,
    loaded: shelvesLoaded,
    error: shelvesError,
    selectedShelfID,
    selectShelf
  } = useShelvesStore();

  const fromShell = getShell()?.createShelfPicker?.();
  if (fromShell) {
    return fromShell;
  }

  const remoteURLs = ref<Map<string, string>>(new Map());
  watch(
    shelves,
    async (current) => {
      const list = getPlatformCapabilities().shelves?.listShelfDetails;
      if (!list || current.length === 0) {
        return;
      }
      const details = await list().catch(() => null);
      if (details && current === shelves.value) {
        remoteURLs.value = new Map(
          details.filter((detail) => detail.source).map((detail) => [detail.id, detail.url])
        );
      }
    },
    { immediate: true }
  );

  return {
    items: computed(() => {
      const origins = shelfOriginLabels(shelves.value, remoteURLs.value);
      return shelves.value.map((shelf) => ({
        id: shelf.id,
        name: shelf.name,
        typeLabel: '',
        originLabel: origins.get(shelf.id)
      }));
    }),
    value: computed(() => selectedShelfID.value),
    disabled: computed(() => shelvesLoading.value || shelves.value.length === 0),
    loading: shelvesLoading,
    error: computed(() => shelvesError.value),
    placeholder: computed(() => {
      const awaitingFirstLoad = !shelvesLoaded.value && !shelvesError.value;
      if (shelvesLoading.value || awaitingFirstLoad) {
        return t('layout.shelf.loading');
      }
      return shelves.value.length === 0 ? t('layout.shelf.empty') : '';
    }),
    manageTo: getPlatformCapabilities().shelves ? { path: '/settings', query: { tab: 'shelves' } } : null,
    select: async (id: string) => {
      selectShelf(id);
      await options.onServerShelfSelected(id);
    }
  };
}
