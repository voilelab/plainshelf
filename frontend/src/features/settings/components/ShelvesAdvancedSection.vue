<template>
  <section class="panel settings-group" data-testid="shelves-advanced">
    <details class="settings-advanced" @toggle="onToggle">
      <summary class="settings-advanced-summary">{{ t('settings.shelves.advancedSettings') }}</summary>
      <div class="settings-advanced-body shelves-advanced-body">
        <section class="panel settings-group">
          <h3>{{ t('settings.bookCache.title') }}</h3>
          <p class="setting-description">{{ t('settings.bookCache.description') }}</p>

          <p v-if="bookCacheError" class="settings-message settings-message-error" role="alert">
            {{ bookCacheError }}
          </p>
          <p v-else-if="bookCacheExported" class="settings-message" role="status">
            {{ t('settings.bookCache.success') }}
          </p>

          <div>
            <button
              type="button"
              class="button"
              :disabled="bookCacheExporting || exportableShelves.length === 0"
              @click="onExportBookCache"
            >
              {{ bookCacheExporting ? t('settings.bookCache.exporting') : t('settings.bookCache.export') }}
            </button>
          </div>
        </section>

        <IgnoredDirsPanel v-if="editsIgnoredDirs" @notices="notices = $event" />
      </div>
    </details>

    <div
      v-if="!expanded && notices.length > 0"
      class="shelves-advanced-notices"
      role="status"
      data-testid="shelves-advanced-notices"
    >
      <strong>{{ t('settings.ignoredDirs.title') }}</strong>
      <p v-for="notice in notices" :key="notice">{{ notice }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { exportShelfBookCache } from '@/api/shelves';
import IgnoredDirsPanel from '@/features/settings/components/IgnoredDirsPanel.vue';
import { useI18n } from '@/i18n';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';

interface ExportableShelf {
  id: string;
  readOnly?: boolean;
  open_error?: string;
}

const props = defineProps<{ shelves: readonly ExportableShelf[] }>();

const { t } = useI18n();

const { editsIgnoredDirs } = getPlatformCapabilities();

const expanded = ref(false);
const notices = ref<string[]>([]);
const bookCacheExporting = ref(false);
const bookCacheExported = ref(false);
const bookCacheError = ref('');

const exportableShelves = computed(() =>
  props.shelves.filter((shelf) => !shelf.readOnly && !shelf.open_error)
);

function onToggle(event: Event): void {
  expanded.value = (event.target as HTMLDetailsElement).open;
}

async function onExportBookCache(): Promise<void> {
  bookCacheError.value = '';
  bookCacheExported.value = false;
  bookCacheExporting.value = true;

  try {
    for (const shelf of exportableShelves.value) {
      await exportShelfBookCache(shelf.id);
    }
    bookCacheExported.value = true;
  } catch (err) {
    bookCacheError.value = err instanceof Error ? err.message : t('settings.bookCache.failed');
  } finally {
    bookCacheExporting.value = false;
  }
}
</script>

<style scoped src="../styles/settings-form.css"></style>

<style scoped>
.shelves-advanced-body {
  display: grid;
  gap: 16px;
}

.shelves-advanced-notices {
  background: var(--warning-soft);
  border: 1px solid var(--warning-border);
  border-radius: 8px;
  color: var(--warning-text);
  font-size: 13px;
  padding: 8px 12px;
}

.shelves-advanced-notices p {
  margin: 4px 0 0;
}
</style>
