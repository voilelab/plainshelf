<template>
  <div class="skipped-dirs" data-testid="skipped-dirs">
    <h4 class="skipped-dirs-title">{{ t('settings.skippedDirs.title') }}</h4>
    <p class="setting-description">{{ t('settings.skippedDirs.description') }}</p>

    <div class="skipped-dirs-actions">
      <button
        type="button"
        class="button"
        :disabled="loading"
        data-testid="skipped-dirs-check"
        @click="check"
      >
        {{ loading ? t('settings.skippedDirs.checking') : t('settings.skippedDirs.check') }}
      </button>
    </div>

    <p v-if="error" class="settings-message settings-message-error" role="alert">{{ error }}</p>

    <template v-if="report">
      <p v-if="!report.available" class="setting-description" data-testid="skipped-dirs-unavailable">
        {{ t('settings.skippedDirs.unavailable') }}
      </p>
      <p v-else-if="report.dirs.length === 0" class="setting-description" data-testid="skipped-dirs-none">
        {{ t('settings.skippedDirs.none') }}
      </p>
      <template v-else>
        <div v-if="split.withBooks.length > 0" class="skipped-dirs-warning" role="status" data-testid="skipped-dirs-with-books">
          <p class="skipped-dirs-warning-text">
            {{ t('settings.skippedDirs.holdBooks', { count: split.withBooks.length }) }}
          </p>
          <ul class="skipped-dirs-list">
            <li v-for="dir in split.withBooks" :key="skippedDirPath(dir)">
              <span class="skipped-dirs-path">{{ skippedDirPath(dir) }}</span>
              — {{ t('settings.skippedDirs.books', { count: dir.books ?? 0 }) }} · {{ ruleLabel(dir) }}
              <span v-if="dir.reason" class="skipped-dirs-reason">({{ dir.reason }})</span>
            </li>
          </ul>
        </div>
        <p v-else class="setting-description" data-testid="skipped-dirs-no-books">
          {{ t('settings.skippedDirs.noBooks') }}
        </p>

        <details v-if="split.rest.length > 0" class="skipped-dirs-rest" data-testid="skipped-dirs-rest">
          <summary>{{ t('settings.skippedDirs.showRest', { count: split.rest.length }) }}</summary>
          <ul class="skipped-dirs-list">
            <li v-for="dir in split.rest" :key="skippedDirPath(dir)">
              <span class="skipped-dirs-path">{{ skippedDirPath(dir) }}</span>
              — {{ dir.books === null ? t('settings.skippedDirs.unreadable') : t('settings.skippedDirs.noBooksHere') }}
              · {{ ruleLabel(dir) }}
            </li>
          </ul>
        </details>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import { getSkippedDirs, type SkippedDir, type SkippedDirsReport } from '@/api/skippedDirs';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useI18n } from '@/i18n';
import { skippedDirPath, splitSkippedDirs } from '@/features/settings/utils/skippedDirs';

const emit = defineEmits<{ holdBooks: [count: number] }>();

const { t } = useI18n();
const { selectedShelfID } = useShelvesStore();

const report = ref<SkippedDirsReport | null>(null);
const loading = ref(false);
const error = ref('');

const split = computed(() => splitSkippedDirs(report.value?.dirs ?? []));

watch(() => split.value.withBooks.length, (count) => emit('holdBooks', count), { immediate: true });

function ruleLabel(dir: SkippedDir): string {
  switch (dir.rule) {
    case 'hidden':
      return t('settings.skippedDirs.ruleHidden');
    case 'shelf_json':
      return t('settings.skippedDirs.ruleShelfConfig');
    default:
      return t('settings.skippedDirs.ruleDefault');
  }
}

async function check(): Promise<void> {
  const shelfID = selectedShelfID.value;
  if (!shelfID || loading.value) {
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const next = await getSkippedDirs(shelfID);
    if (shelfID === selectedShelfID.value) {
      report.value = next;
    }
  } catch (err) {
    if (shelfID === selectedShelfID.value) {
      error.value = err instanceof Error ? err.message : t('settings.skippedDirs.failed');
    }
  } finally {
    loading.value = false;
  }
}

watch(selectedShelfID, () => {
  report.value = null;
  error.value = '';
});
</script>

<style scoped src="../styles/settings-form.css"></style>

<style scoped>
.skipped-dirs {
  border-top: 1px solid var(--border);
  display: grid;
  gap: 8px;
  padding-top: 12px;
}

.skipped-dirs-title {
  font-size: 14px;
  margin: 0;
}

.skipped-dirs-actions {
  display: flex;
}

.skipped-dirs-warning {
  background: var(--warning-soft);
  border: 1px solid var(--warning-border);
  border-radius: 8px;
  color: var(--warning-text);
  font-size: 13px;
  padding: 8px 12px;
}

.skipped-dirs-warning-text {
  font-weight: 600;
  margin: 0 0 4px;
}

.skipped-dirs-list {
  font-size: 13px;
  margin: 4px 0 0;
  padding-left: 20px;
}

.skipped-dirs-path {
  font-family: monospace;
}

.skipped-dirs-reason {
  color: var(--text-secondary);
}

.skipped-dirs-rest {
  color: var(--text-secondary);
  font-size: 13px;
}

.skipped-dirs-rest summary {
  cursor: pointer;
}
</style>
