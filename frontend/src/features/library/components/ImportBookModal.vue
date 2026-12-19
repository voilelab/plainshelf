<template>
  <BaseDialog :open="open" :title="t('libraryForms.importBook.title')" :busy="submitting" @close="onClose">
    <section
      class="panel import-modal"
      :class="{ 'is-drop-target': isDropTarget }"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <header class="import-header">
        <h2>{{ t('libraryForms.importBook.title') }}</h2>
        <button
          class="icon-close"
          type="button"
          :aria-label="t('libraryForms.importBook.closeLabel')"
          :disabled="submitting"
          @click="onClose"
        >
          ×
        </button>
      </header>

      <p class="meta">{{ t('libraryForms.importBook.description') }}</p>

      <div v-if="success" class="success">{{ success }}</div>
      <div v-if="error" class="error">{{ error }}</div>

      <section v-if="chapterSuggestion" class="chapter-suggestion" aria-live="polite">
        <p class="chapter-suggestion-prompt">
          {{ t('libraryForms.importBook.chapterSuggestion.prompt', { count: chapterSuggestion.chapters }) }}
        </p>
        <div class="chapter-suggestion-actions">
          <button
            class="button primary"
            type="button"
            :disabled="convertingChapters"
            @click="onConvertChapters"
          >
            {{ convertingChapters
              ? t('libraryForms.importBook.chapterSuggestion.converting')
              : t('libraryForms.importBook.chapterSuggestion.convert') }}
          </button>
          <button
            class="button"
            type="button"
            :disabled="convertingChapters"
            @click="onDismissChapters"
          >
            {{ t('libraryForms.importBook.chapterSuggestion.dismiss') }}
          </button>
        </div>
        <p v-if="chapterConversionError" class="file-error" role="alert">{{ chapterConversionError }}</p>
      </section>

      <form class="import-form" @submit.prevent="onSubmit">
        <label class="field">
          <span class="label">{{ t('libraryForms.importBook.fileLabel') }}</span>
          <input
            ref="bookInput"
            class="input file-input"
            type="file"
            accept=".txt,.md,.epub,.cbz,.pdf,text/plain,text/markdown,application/epub+zip,application/vnd.comicbook+zip,application/x-cbz,application/pdf"
            :disabled="submitting"
            multiple
            @change="onBookFileChange"
          />
        </label>

        <section v-if="showEpubOptions" class="epub-options">
          <h3 class="epub-options-title">{{ t('libraryForms.importBook.epubTitle') }}</h3>
          <p class="meta">{{ t('libraryForms.importBook.epubDescription') }}</p>

          <label class="field">
            <span class="label">{{ t('libraryForms.importBook.convertTo') }}</span>
            <SelectRoot
              :model-value="epubStrategy.preset"
              :disabled="submitting"
              @update:model-value="onPresetSelect"
            >
              <SelectTrigger class="input select-trigger">
                <SelectValue />
              </SelectTrigger>
              <SelectPortal>
                <SelectContent class="reka-menu" position="popper" align="start" :side-offset="6">
                  <SelectViewport>
                    <SelectItem
                      v-for="opt in epubPresetOptions"
                      :key="opt.value"
                      class="reka-menu-item"
                      :value="opt.value"
                    >
                      <SelectItemText>{{ opt.label }}</SelectItemText>
                    </SelectItem>
                  </SelectViewport>
                </SelectContent>
              </SelectPortal>
            </SelectRoot>
          </label>

          <p v-if="epubStrategy.preset === 'plain'" class="meta epub-hint">
            {{ t('libraryForms.importBook.plainHint') }}
          </p>
          <p v-if="epubStrategy.preset === 'images'" class="meta epub-hint">
            {{ t('libraryForms.importBook.imagesHint') }}
          </p>

          <label v-if="epubStrategy.preset !== 'images'" class="epub-checkbox">
            <input
              type="checkbox"
              :checked="epubStrategy.include_description"
              :disabled="submitting"
              @change="onIncludeDescriptionChange"
            />
            <span>{{ t('libraryForms.importBook.includeDescription') }}</span>
          </label>
        </section>

        <section v-if="showProgress" class="import-progress" aria-live="polite">
          <ProgressBar :value="progress.percentage" :label="progressText" />
          <p class="import-progress-text">{{ progressText }}</p>
        </section>

        <section v-if="files.length > 0" class="selected-files" aria-live="polite">
          <h3 class="selected-files-title">{{ t('libraryForms.importBook.selectedFiles') }}</h3>
          <ul class="file-list">
            <li v-for="(item, index) in files" :key="`${item.filename}-${index}`" class="file-item">
              <p class="file-name">{{ item.filename }}</p>
              <p class="file-meta">{{ t('libraryForms.importBook.fileTitle', { title: item.title }) }}</p>
              <p class="file-meta">
                {{ t('libraryForms.importBook.fileStatus') }}
                <span class="file-status" :class="`status-${item.status}`">{{ statusLabel(item.status) }}</span>
              </p>
              <p v-if="item.status === 'failed' && item.error" class="file-error">{{ item.error }}</p>
            </li>
          </ul>
        </section>

        <div class="actions">
          <button
            v-if="showProgress"
            class="button"
            type="button"
            :disabled="cancelRequested"
            @click="abort"
          >
            {{ cancelRequested ? t('libraryForms.importBook.aborting') : t('libraryForms.importBook.abort') }}
          </button>
          <button v-if="completed" class="button primary" type="button" @click="onClose">
            {{ t('libraryForms.importBook.done') }}
          </button>
          <template v-else>
            <button class="button" type="button" :disabled="submitting" @click="onClose">{{ t('common.cancel') }}</button>
            <button class="button primary" type="submit" :disabled="submitting || files.length === 0">
              {{ submitting ? t('libraryForms.importBook.submitting') : t('libraryForms.importBook.submit') }}
            </button>
          </template>
        </div>
      </form>
    </section>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
  type AcceptableValue
} from 'reka-ui';
import BaseDialog from '@/components/BaseDialog.vue';
import ProgressBar from '@/components/ProgressBar.vue';
import { useImportBook, type ImportSubmitResult } from '@/features/library/composables/useImportBook';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { hasFileTransfer, readDroppedFiles, readSelectedFiles } from '@/utils/file';
import { getEpubImportStrategySetting } from '@/api/settings';
import type { EpubUploadPreset } from '@/types/book';

import { useI18n } from '@/i18n';

const { t } = useI18n();

const epubPresetOptions = computed<{ value: EpubUploadPreset; label: string }[]>(() => [
  { value: 'markdown', label: t('libraryForms.importBook.presetMarkdown') },
  { value: 'plain', label: t('libraryForms.importBook.presetPlain') },
  { value: 'images', label: t('libraryForms.importBook.presetImages') }
]);

function statusLabel(status: string): string {
  return t(`libraryForms.importBook.statuses.${status}`);
}

const props = defineProps<{
  open: boolean;
  currentFolderPath?: string;
  droppedFiles?: File[];
  localPaths?: string[];
}>();

const emit = defineEmits<{
  close: [];
  imported: [{
    total: number;
    successCount: number;
    failedCount: number;
    cancelledCount: number;
    cancelled: boolean;
    firstImportedId?: string;
  }];
}>();

const {
  files,
  submitting,
  cancelRequested,
  success,
  error,
  epubStrategy,
  pendingLocalPaths,
  progress,
  chapterSuggestion,
  convertingChapters,
  chapterConversionError,
  setEpubStrategy,
  hasEpubFile,
  setBookFiles,
  setLocalPaths,
  submitFiles,
  submitLocalPaths,
  submitPendingLocalPaths,
  detectChapterConversion,
  applyChapterConversion,
  dismissChapterSuggestion,
  clearImportSelection,
  abort,
  reset
} = useImportBook();
const { fetchBooks } = useBookStore();
const { fetchFolders } = useFolderStore();

const bookInput = ref<HTMLInputElement | null>(null);
const isDropTarget = ref(false);
const selectedFiles = ref<File[]>([]);

const showEpubOptions = computed(() =>
  (selectedFiles.value.length > 0 || pendingLocalPaths.value.length > 0) && hasEpubFile()
);

const showProgress = computed(() => submitting.value && progress.value.total > 1);
const completed = computed(() => Boolean(success.value) && files.value.length === 0 && !submitting.value);

const progressText = computed(() =>
  t('libraryForms.importBook.progress', {
    current: progress.value.current,
    total: progress.value.total,
    filename: progress.value.filename
  })
);

function onBookFileChange(event: Event): void {
  const nextFiles = readSelectedFiles(event);
  selectedFiles.value = nextFiles;
  setBookFiles(nextFiles);
}

function onPresetSelect(value: AcceptableValue): void {
  setEpubStrategy({ ...epubStrategy.value, preset: value as EpubUploadPreset });
}

function onIncludeDescriptionChange(event: Event): void {
  const target = event.target as HTMLInputElement;
  setEpubStrategy({ ...epubStrategy.value, include_description: target.checked });
}

async function hydrateEpubStrategy(): Promise<void> {
  try {
    setEpubStrategy(await getEpubImportStrategySetting());
  } catch {
  }
}

function clearFileInputs(): void {
  if (bookInput.value) {
    bookInput.value.value = '';
  }
}

function applyDroppedFiles(nextFiles: File[]): void {
  if (nextFiles.length === 0 || submitting.value) {
    return;
  }
  selectedFiles.value = nextFiles;
  setBookFiles(nextFiles);
  clearFileInputs();
}

function onClose(): void {
  if (submitting.value) {
    return;
  }
  emit('close');
}

function onDragOver(event: DragEvent): void {
  if (!hasFileTransfer(event.dataTransfer)) {
    return;
  }

  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy';
  }
  if (!submitting.value) {
    isDropTarget.value = true;
  }
}

function onDragLeave(event: DragEvent): void {
  const relatedTarget = event.relatedTarget;
  const currentTarget = event.currentTarget;
  if (
    relatedTarget instanceof Node &&
    currentTarget instanceof Node &&
    currentTarget.contains(relatedTarget)
  ) {
    return;
  }

  isDropTarget.value = false;
}

function onDrop(event: DragEvent): void {
  if (!hasFileTransfer(event.dataTransfer)) {
    return;
  }

  event.preventDefault();
  isDropTarget.value = false;
  applyDroppedFiles(readDroppedFiles(event));
}

async function finishImport(result: ImportSubmitResult | null): Promise<void> {
  if (!result) {
    return;
  }

  if (result.successCount > 0) {
    await Promise.all([fetchBooks(), fetchFolders()]);
  }

  emit('imported', result);

  await detectChapterConversion(result);

  if (result.cancelled || result.failedCount > 0) {
    return;
  }

  if (chapterSuggestion.value) {
    return;
  }

  clearImportedFiles();
}

function clearImportedFiles(): void {
  clearFileInputs();
  selectedFiles.value = [];
  clearImportSelection();
}

async function onConvertChapters(): Promise<void> {
  if (!(await applyChapterConversion())) {
    return;
  }
  clearImportedFiles();
  await fetchBooks();
}

function onDismissChapters(): void {
  dismissChapterSuggestion();
  clearImportedFiles();
}

async function onSubmit(): Promise<void> {
  if (pendingLocalPaths.value.length > 0) {
    await finishImport(await submitPendingLocalPaths(props.currentFolderPath));
    return;
  }
  await finishImport(await submitFiles(props.currentFolderPath));
}

async function runLocalPathsImport(): Promise<void> {
  const paths = props.localPaths ?? [];
  if (paths.length === 0 || submitting.value) {
    return;
  }
  if (paths.some((localPath) => /\.epub$/i.test(localPath))) {
    selectedFiles.value = [];
    clearFileInputs();
    setLocalPaths(paths);
    return;
  }
  await finishImport(await submitLocalPaths(paths, props.currentFolderPath));
}

watch(
  () => props.open,
  async (open) => {
    if (!open) {
      return;
    }

    await nextTick();
    bookInput.value?.focus();
  }
);

watch(
  () => props.open,
  (open) => {
    if (!open) {
      return;
    }

    void hydrateEpubStrategy();
  },
  { immediate: true }
);

watch(
  () => props.open,
  (open) => {
    if (open) {
      return;
    }

    isDropTarget.value = false;
    clearFileInputs();
    selectedFiles.value = [];
    reset();
  }
);

watch(
  () => props.open,
  (open) => {
    if (!open) {
      return;
    }

    if ((props.localPaths ?? []).length > 0) {
      return;
    }

    applyDroppedFiles(props.droppedFiles ?? []);
  }
);

watch(
  () => props.droppedFiles,
  (nextFiles) => {
    if (!props.open) {
      return;
    }

    applyDroppedFiles(nextFiles ?? []);
  }
);

watch(
  () => props.open,
  (open) => {
    if (!open) {
      return;
    }

    void runLocalPathsImport();
  }
);

watch(
  () => props.localPaths,
  () => {
    if (!props.open) {
      return;
    }

    void runLocalPathsImport();
  }
);
</script>

<style scoped>
.import-modal {
  display: grid;
  gap: 10px;
  max-height: calc(100vh / var(--app-zoom, 1) - 32px);
  overflow: auto;
  padding: 16px;
  width: min(100%, 620px);
}

.import-modal.is-drop-target {
  border: 2px dashed var(--accent-strong);
  box-shadow: 0 0 0 3px rgb(var(--accent-rgb) / 0.18);
}

.import-header {
  align-items: center;
  display: flex;
  justify-content: space-between;
}

.import-header h2 {
  margin: 0;
}

.icon-close {
  align-items: center;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--muted);
  cursor: pointer;
  display: inline-flex;
  font-size: 20px;
  height: 32px;
  justify-content: center;
  line-height: 1;
  width: 32px;
}

.icon-close:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.field {
  display: grid;
  gap: 6px;
}

.label {
  color: var(--muted);
  font-size: 13px;
}

.import-form {
  display: grid;
  gap: 12px;
}

.file-input {
  padding-bottom: 7px;
  padding-top: 7px;
}

.actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  margin-top: 4px;
}

.import-progress {
  border: 1px solid var(--border);
  border-radius: 10px;
  display: grid;
  gap: 8px;
  padding: 10px;
}

.import-progress-text {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
}

.selected-files {
  border: 1px solid var(--border);
  border-radius: 10px;
  display: grid;
  gap: 8px;
  padding: 10px;
}

.selected-files-title {
  font-size: 14px;
  font-weight: 600;
  margin: 0;
}

.file-list {
  display: grid;
  gap: 8px;
  list-style: none;
  margin: 0;
  padding: 0;
}

.file-item {
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 10px;
}

.file-name {
  font-weight: 600;
  margin: 0;
}

.file-meta {
  color: var(--muted);
  font-size: 12px;
  margin: 4px 0 0;
}

.file-status {
  font-weight: 600;
  text-transform: lowercase;
}

.status-pending {
  color: var(--text-secondary);
}

.status-importing {
  color: var(--accent-strong);
}

.status-success {
  color: var(--success-text);
}

.status-failed {
  color: var(--danger-text);
}

.status-cancelled {
  color: var(--warning-text);
}

.file-error {
  color: var(--danger-text);
  font-size: 12px;
  margin: 6px 0 0;
}

.success {
  background: var(--success-soft);
  border: 1px solid var(--success-border);
  border-radius: 10px;
  color: var(--success-text);
  padding: 14px;
}

.chapter-suggestion {
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  border-radius: 10px;
  display: grid;
  gap: 10px;
  padding: 14px;
}

.chapter-suggestion-prompt {
  color: var(--accent-text);
  font-weight: 600;
  margin: 0;
}

.chapter-suggestion-actions {
  display: flex;
  gap: 8px;
}

@media (max-width: 720px) {
  .import-modal {
    width: 100%;
    max-height: calc(100vh / var(--app-zoom, 1) - 20px);
    padding: 14px;
  }
}
</style>
