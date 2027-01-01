<template>
  <BaseDialog :open="open" :title="t('bookDetail.transfer.title')" :busy="busy" @close="emit('close')">
    <section class="panel transfer-modal">
      <h2>{{ t('bookDetail.transfer.title') }}</h2>

      <template v-if="!started">
        <p class="transfer-intro">{{ t('bookDetail.transfer.description', { title: bookTitle }) }}</p>

        <p v-if="destinationShelves.length === 0" class="transfer-empty">
          {{ shelvesError || t('bookDetail.transfer.noShelves') }}
        </p>

        <template v-else>
          <label class="transfer-field">
            <span>{{ t('bookDetail.transfer.shelfLabel') }}</span>
            <select v-model="targetShelfId" class="input">
              <option value="" disabled>{{ t('bookDetail.transfer.chooseShelf') }}</option>
              <option v-for="shelf in destinationShelves" :key="shelf.id" :value="shelf.id">
                {{ shelf.name }}
              </option>
            </select>
          </label>

          <label class="transfer-field">
            <span>{{ t('bookDetail.transfer.folderLabel') }}</span>
            <select v-model="targetFolder" class="input" :disabled="!targetShelfId || loadingFolders">
              <option value="/">{{ t('bookDetail.transfer.rootFolder') }}</option>
              <option v-for="folder in shelfFolders" :key="folder" :value="folder">{{ folder }}</option>
            </select>
            <span v-if="loadingFolders" class="transfer-hint">{{ t('bookDetail.transfer.loadingFolders') }}</span>
            <span v-else-if="folderError" class="transfer-error" role="alert">{{ folderError }}</span>
          </label>

          <fieldset class="transfer-field transfer-modes">
            <legend>{{ t('bookDetail.transfer.modeLabel') }}</legend>
            <label class="transfer-mode">
              <input v-model="mode" type="radio" value="copy" />
              <span class="transfer-mode-text">
                <span class="transfer-mode-name">{{ t('bookDetail.transfer.modeCopy') }}</span>
                <span class="transfer-mode-hint">{{ t('bookDetail.transfer.modeCopyHint') }}</span>
              </span>
            </label>
            <label v-if="moveAvailable" class="transfer-mode">
              <input v-model="mode" type="radio" value="move" />
              <span class="transfer-mode-text">
                <span class="transfer-mode-name">{{ t('bookDetail.transfer.modeMove') }}</span>
                <span class="transfer-mode-hint">{{ t('bookDetail.transfer.modeMoveHint') }}</span>
              </span>
            </label>
            <p v-else class="transfer-hint">{{ t('bookDetail.transfer.readOnlySource') }}</p>
          </fieldset>
        </template>

        <p v-if="error" class="transfer-error" role="alert">{{ error }}</p>

        <footer>
          <button type="button" class="button" :disabled="busy" @click="emit('close')">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="button primary"
            :disabled="busy || !canSubmit"
            @click="submit"
          >
            {{ t('bookDetail.transfer.confirm') }}
          </button>
        </footer>
      </template>

      <template v-else>
        <p class="transfer-status">{{ statusText }}</p>
        <ProgressBar :value="percentage" :label="t('bookDetail.transfer.progressLabel')" />
        <p class="transfer-progress-value">{{ Math.round(percentage) }}%</p>
        <p v-if="error" class="transfer-error" role="alert">{{ error }}</p>
        <footer>
          <button type="button" class="button primary" :disabled="!finished" @click="emit('close')">
            {{ t('bookDetail.transfer.close') }}
          </button>
        </footer>
      </template>
    </section>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import BaseDialog from '@/components/BaseDialog.vue';
import ProgressBar from '@/components/ProgressBar.vue';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useTransferForm } from '@/composables/useTransferForm';
import type { BookTransferMode } from '@/api/books';
import type { TaskStatus } from '@/types/task';
import { useI18n } from '@/i18n';

const props = defineProps<{
  open: boolean;
  bookTitle: string;
  busy: boolean;
  started: boolean;
  finished: boolean;
  status: TaskStatus;
  percentage: number;
  error?: string;
}>();

const emit = defineEmits<{
  close: [];
  submit: [payload: { targetShelfId: string; targetFolder: string; mode: BookTransferMode }];
}>();

const { t } = useI18n();
const {
  transferDestinationShelves: destinationShelves,
  error: shelvesError
} = useShelvesStore();

const {
  targetShelfId,
  targetFolder,
  mode,
  shelfFolders,
  loadingFolders,
  folderError,
  moveAvailable,
  effectiveMode,
  canSubmit
} = useTransferForm(
  () => props.open,
  () => t('bookDetail.transfer.foldersFailed')
);

const statusText = computed(() => {
  switch (props.status) {
    case 'completed':
      return effectiveMode.value === 'move'
        ? t('bookDetail.transfer.completedMove')
        : t('bookDetail.transfer.completedCopy');
    case 'partially_completed':
      return t('bookDetail.transfer.partial');
    case 'failed':
      return t('bookDetail.transfer.failed');
    case 'running':
      return t('bookDetail.transfer.running');
    default:
      return t('bookDetail.transfer.pending');
  }
});

function submit(): void {
  if (!canSubmit.value) {
    return;
  }
  emit('submit', {
    targetShelfId: targetShelfId.value,
    targetFolder: targetFolder.value === '/' ? '' : targetFolder.value,
    mode: effectiveMode.value
  });
}
</script>

<style scoped>
.transfer-modal {
  display: grid;
  gap: 16px;
  max-width: 460px;
  padding: 18px;
  width: min(100%, 460px);
}

.transfer-modal h2 {
  margin: 0;
}

.transfer-intro {
  color: var(--text-secondary);
  margin: 0;
}

.transfer-empty {
  color: var(--text-secondary);
  margin: 0;
}

.transfer-field {
  display: grid;
  gap: 6px;
}

.transfer-modes {
  border: 1px solid var(--border);
  border-radius: 10px;
  margin: 0;
  padding: 12px;
}

.transfer-modes legend {
  font-weight: 600;
  padding: 0 4px;
}

.transfer-mode {
  align-items: start;
  display: flex;
  gap: 10px;
  padding: 6px 0;
}

.transfer-mode-text {
  display: grid;
  gap: 2px;
}

.transfer-mode-name {
  font-weight: 600;
}

.transfer-mode-hint {
  color: var(--muted);
  font-size: 13px;
}

.transfer-hint {
  color: var(--muted);
  font-size: 13px;
}

.transfer-status {
  margin: 0;
}

.transfer-progress-value {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
  text-align: right;
}

.transfer-error {
  color: var(--danger-ink);
  font-size: 13px;
  margin: 0;
}

.transfer-modal footer {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>
