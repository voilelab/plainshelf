<template>
  <section class="panel settings-group" data-testid="ignored-dirs-panel">
    <h3>{{ t('settings.ignoredDirs.title') }}</h3>
    <p class="setting-description">
      {{ t('settings.ignoredDirs.description', { shelf: shelfName }) }}
    </p>
    <p class="setting-description ignored-dirs-replaces" data-testid="ignored-dirs-replaces">
      {{ t('settings.ignoredDirs.replaces') }}
    </p>

    <p v-if="loading" class="setting-description">{{ t('settings.ignoredDirs.loading') }}</p>

    <p v-if="error" class="settings-message settings-message-error" role="alert">
      {{ error }}
      <button v-if="conflict || !state" type="button" class="button ignored-dirs-reload" @click="load">
        {{ t('settings.ignoredDirs.reload') }}
      </button>
    </p>

    <template v-if="state">
      <p class="setting-description" data-testid="ignored-dirs-source">
        {{ state.fromShelfConfig ? t('settings.ignoredDirs.sourceShelfConfig') : t('settings.ignoredDirs.sourceDefault') }}
      </p>
      <p v-if="readOnly" class="setting-description" data-testid="ignored-dirs-read-only">
        {{ t('settings.ignoredDirs.readOnly') }}
      </p>

      <p
        v-if="missing.length > 0"
        class="ignored-dirs-warning"
        role="status"
        data-testid="ignored-dirs-missing-defaults"
      >
        {{ t('settings.ignoredDirs.missingDefaults', { names: missing.join(', ') }) }}
      </p>

      <p v-if="draft.length === 0" class="setting-description">{{ t('settings.ignoredDirs.empty') }}</p>
      <table v-else class="ignored-dirs-table">
        <thead>
          <tr>
            <th>{{ t('settings.ignoredDirs.name') }}</th>
            <th>{{ t('settings.ignoredDirs.reason') }}</th>
            <th v-if="!readOnly"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(dir, index) in draft" :key="index">
            <template v-if="readOnly">
              <td class="ignored-dirs-name">{{ dir.name }}</td>
              <td>{{ dir.reason }}</td>
            </template>
            <template v-else>
              <td>
                <input
                  v-model="dir.name"
                  class="ignored-dirs-input"
                  type="text"
                  :aria-label="t('settings.ignoredDirs.name')"
                  :disabled="saving"
                  data-testid="ignored-dir-name"
                />
              </td>
              <td>
                <input
                  v-model="dir.reason"
                  class="ignored-dirs-input"
                  type="text"
                  :aria-label="t('settings.ignoredDirs.reason')"
                  :placeholder="t('settings.ignoredDirs.reasonPlaceholder')"
                  :disabled="saving"
                  data-testid="ignored-dir-reason"
                />
              </td>
              <td class="ignored-dirs-action">
                <button
                  type="button"
                  class="button"
                  :disabled="saving"
                  data-testid="ignored-dir-remove"
                  @click="draft.splice(index, 1)"
                >
                  {{ t('settings.ignoredDirs.remove') }}
                </button>
              </td>
            </template>
          </tr>
        </tbody>
      </table>

      <template v-if="!readOnly">
        <p v-if="blankName" class="setting-description">{{ t('settings.ignoredDirs.nameRequired') }}</p>
        <p v-if="saved" class="settings-message" role="status">{{ t('settings.ignoredDirs.saved') }}</p>
        <div class="ignored-dirs-actions">
          <button type="button" class="button" :disabled="saving" data-testid="ignored-dir-add" @click="addRow">
            {{ t('settings.ignoredDirs.add') }}
          </button>
          <button
            v-if="dirty"
            type="button"
            class="button"
            :disabled="saving"
            data-testid="ignored-dirs-discard"
            @click="discard"
          >
            {{ t('settings.ignoredDirs.discard') }}
          </button>
          <button
            v-if="state.fromShelfConfig"
            type="button"
            class="button"
            :disabled="saving"
            data-testid="ignored-dirs-reset"
            @click="onReset"
          >
            {{ t('settings.ignoredDirs.reset') }}
          </button>
          <button
            type="button"
            class="button primary"
            :disabled="saving || !dirty || blankName"
            data-testid="ignored-dirs-save"
            @click="onSave"
          >
            {{ saving ? t('settings.ignoredDirs.saving') : t('settings.ignoredDirs.save') }}
          </button>
        </div>
        <p v-if="state.fromShelfConfig" class="setting-description">{{ t('settings.ignoredDirs.resetHelp') }}</p>
      </template>
    </template>

    <SkippedDirsSection :key="diagnosticsKey" @hold-books="dirsWithBooks = $event" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';

import { ApiError } from '@/api/client';
import {
  getIgnoredDirs,
  resetIgnoredDirs,
  saveIgnoredDirs,
  SHELF_CONFIG_CONFLICT,
  type IgnoredDir,
  type IgnoredDirsState
} from '@/api/ignoredDirs';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useI18n } from '@/i18n';
import SkippedDirsSection from '@/features/settings/components/SkippedDirsSection.vue';
import { missingDefaults, sameIgnoredDirs, trimIgnoredDirs } from '@/features/settings/utils/ignoredDirs';

const emit = defineEmits<{ notices: [messages: string[]] }>();

const { t } = useI18n();
const { selectedShelfID, selectedShelf, ensureShelvesLoaded } = useShelvesStore();
const { writesEnabled } = useWriteAccess();

const state = ref<IgnoredDirsState | null>(null);
const draft = ref<IgnoredDir[]>([]);
const loading = ref(false);
const saving = ref(false);
const saved = ref(false);
const error = ref('');
const conflict = ref(false);
const diagnosticsKey = ref(0);
const dirsWithBooks = ref(0);

const shelfName = computed(() => selectedShelf.value?.name ?? selectedShelfID.value);
const readOnly = computed(() => state.value?.readOnly === true || !writesEnabled.value);
const trimmed = computed(() => trimIgnoredDirs(draft.value));
const dirty = computed(() => state.value !== null && !sameIgnoredDirs(trimmed.value, state.value.dirs));
const blankName = computed(() => trimmed.value.some((dir) => dir.name === ''));
const missing = computed(() => (state.value ? missingDefaults(trimmed.value, state.value.defaults) : []));

const notices = computed(() => [
  ...(error.value ? [error.value] : []),
  ...(missing.value.length > 0
    ? [t('settings.ignoredDirs.missingDefaults', { names: missing.value.join(', ') })]
    : []),
  ...(dirsWithBooks.value > 0 ? [t('settings.skippedDirs.holdBooks', { count: dirsWithBooks.value })] : [])
]);

watch(notices, (messages) => emit('notices', messages), { immediate: true });

function show(next: IgnoredDirsState): void {
  state.value = next;
  draft.value = next.dirs.map((dir) => ({ ...dir }));
}

async function load(): Promise<void> {
  const shelfID = selectedShelfID.value;
  if (!shelfID) {
    return;
  }
  loading.value = true;
  error.value = '';
  conflict.value = false;
  saved.value = false;
  try {
    const next = await getIgnoredDirs(shelfID);
    if (shelfID === selectedShelfID.value) {
      show(next);
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : t('settings.ignoredDirs.loadFailed');
  } finally {
    loading.value = false;
  }
}

function addRow(): void {
  saved.value = false;
  draft.value.push({ name: '', reason: '' });
}

function discard(): void {
  if (state.value) {
    show(state.value);
  }
}

async function write(request: (version: string, shelfID: string) => Promise<IgnoredDirsState>): Promise<void> {
  if (!state.value || saving.value) {
    return;
  }
  const shelfID = selectedShelfID.value;
  saving.value = true;
  saved.value = false;
  error.value = '';
  conflict.value = false;
  try {
    const next = await request(state.value.version, shelfID);
    if (shelfID !== selectedShelfID.value) {
      return;
    }
    show(next);
    saved.value = true;
    diagnosticsKey.value += 1;
    void Promise.all([useBookStore().fetchBooks(), useFolderStore().fetchFolders()]);
  } catch (err) {
    if (shelfID !== selectedShelfID.value) {
      return;
    }
    conflict.value = err instanceof ApiError && err.code === SHELF_CONFIG_CONFLICT;
    error.value = conflict.value
      ? t('settings.ignoredDirs.conflict')
      : err instanceof Error ? err.message : t('settings.ignoredDirs.saveFailed');
  } finally {
    saving.value = false;
  }
}

function onSave(): Promise<void> {
  return write((version, shelfID) => saveIgnoredDirs(trimmed.value, version, shelfID));
}

function onReset(): Promise<void> {
  return write((version, shelfID) => resetIgnoredDirs(version, shelfID));
}

watch(selectedShelfID, () => {
  state.value = null;
  void load();
}, { immediate: true });

onMounted(() => {
  void ensureShelvesLoaded();
});
</script>

<style scoped src="../styles/settings-form.css"></style>

<style scoped>
.ignored-dirs-replaces {
  font-weight: 600;
}

.ignored-dirs-warning {
  background: var(--warning-soft);
  border: 1px solid var(--warning-border);
  border-radius: 8px;
  color: var(--warning-text);
  font-size: 13px;
  margin: 0;
  padding: 8px 12px;
}

.ignored-dirs-table {
  border-collapse: collapse;
  font-size: 13px;
  width: 100%;
}

.ignored-dirs-table th {
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  padding: 4px 8px 6px;
  text-align: left;
}

.ignored-dirs-table td {
  padding: 4px 8px;
}

.ignored-dirs-name {
  font-family: monospace;
}

.ignored-dirs-input {
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  box-sizing: border-box;
  font: inherit;
  font-size: 13px;
  padding: 6px 8px;
  width: 100%;
}

.ignored-dirs-action {
  text-align: right;
  width: 1%;
}

.ignored-dirs-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}

.ignored-dirs-reload {
  margin-left: 8px;
}
</style>
