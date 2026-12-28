<template>
  <div v-if="downloadedOnly" class="downloaded-only-notice" role="status">
    <span>{{ t('library.downloadedOnly.message') }}</span>
    <button type="button" class="button" :disabled="retrying" @click="retry">
      {{ retrying ? t('library.downloadedOnly.retrying') : t('common.retry') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useI18n } from '@/i18n';

const props = defineProps<{ reloadBooks: () => Promise<void> }>();

const { t } = useI18n();
const { downloadedOnly } = useBookStore();
const { fetchFolders } = useFolderStore();
const { fetchShelves } = useShelvesStore();
const retrying = ref(false);

async function retry(): Promise<void> {
  retrying.value = true;
  try {
    await Promise.all([props.reloadBooks(), fetchFolders(), fetchShelves()]);
  } finally {
    retrying.value = false;
  }
}
</script>

<style scoped>
.downloaded-only-notice {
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
