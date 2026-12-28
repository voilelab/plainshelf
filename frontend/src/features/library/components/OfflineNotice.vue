<template>
  <div v-if="offlineReason" class="offline-notice" role="status">
    <span>{{ t(`library.offline.${offlineReason}`) }}</span>
    <button type="button" class="button" :disabled="retrying" @click="retry">
      {{ retrying ? t('library.offline.retrying') : t('common.retry') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useFolderStore } from '@/composables/useFolderStore';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useOfflineReason } from '@/features/library/composables/useOfflineReason';
import { useShelfRefresh } from '@/features/library/composables/useShelfRefresh';
import { useI18n } from '@/i18n';

const props = defineProps<{ reloadBooks: () => Promise<void> }>();

const { t } = useI18n();
const { offlineReason } = useOfflineReason();
const { refresh } = useShelfRefresh();
const { fetchFolders } = useFolderStore();
const { fetchShelves } = useShelvesStore();
const retrying = ref(false);

async function retry(): Promise<void> {
  retrying.value = true;
  try {
    if (offlineReason.value === 'sourceUnreachable') {
      await refresh();
      return;
    }
    await Promise.all([props.reloadBooks(), fetchFolders(), fetchShelves()]);
  } finally {
    retrying.value = false;
  }
}
</script>

<style scoped>
.offline-notice {
  align-items: center;
  background: var(--warning-soft);
  border-radius: 9px;
  color: var(--warning-text);
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  justify-content: space-between;
  margin-bottom: 12px;
  padding: 9px 12px;
}
</style>
