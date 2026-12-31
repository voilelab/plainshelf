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

      <p class="meta">{{ t(isMobileRuntime() ? 'libraryForms.importBook.descriptionMobile' : 'libraryForms.importBook.description') }}</p>
      <p v-if="selectedShelf" class="meta" data-testid="import-target-shelf">
        {{ t('libraryForms.importBook.targetShelf', { name: selectedShelf.name }) }}
      </p>

      <div v-if="success" class="success">{{ success }}</div>
      <div v-if="error" class="error">{{ error }}</div>
      <p v-if="notice" class="import-notice" role="status" data-testid="import-notice">{{ notice }}</p>


      <form class="import-form" @submit.prevent="onSubmit">
        <label class="field">
          <span class="label">{{ t('libraryForms.importBook.fileLabel') }}</span>
          <input
            ref="bookInput"
            class="input file-input"
            type="file"
            :accept="importAccept(getPlatformCapabilities().filePickerMatchesByMime)"
            :disabled="submitting"
            multiple
            @change="onBookFileChange"
          />
        </label>

        <section v-if="showProgress" class="import-progress" aria-live="polite">
          <ProgressBar :value="progress.percentage" :label="progressText" />
          <p class="import-progress-text">{{ progressText }}</p>
        </section>

        <section v-if="groups.length > 0 || skippedFiles.length > 0" class="selected-files" aria-live="polite">
          <h3 class="selected-files-title">{{ t('libraryForms.importBook.selectedFiles') }}</h3>
          <div v-for="group in groups" :key="group.format" class="format-group" :data-format="group.format">
            <div class="format-group-header">
              <span class="format-badge">{{ group.label }}</span>
              <span class="file-meta">{{ t('libraryForms.importBook.groups.count', { count: group.items.length }) }}</span>
            </div>
            <dl class="format-outcome">
              <div>
                <dt>{{ t('libraryForms.importBook.groups.original') }}</dt>
                <dd>{{ group.original }}</dd>
              </div>
              <div>
                <dt>{{ t('libraryForms.importBook.groups.reading') }}</dt>
                <dd data-testid="reading-outcome">{{ group.reading }}</dd>
              </div>
            </dl>
            <ul class="file-list">
              <li v-for="item in group.items" :key="`${item.filename}-${item.index}`" class="file-item">
                <p class="file-name">{{ item.filename }}</p>
                <p class="file-meta">
                  {{ t('libraryForms.importBook.fileStatus') }}
                  <span class="file-status" :class="`status-${item.status}`">{{ statusLabel(item.status) }}</span>
                </p>
                <p v-if="item.status === 'failed' && item.error" class="file-error">{{ item.error }}</p>
              </li>
            </ul>
          </div>
          <div v-if="skippedFiles.length > 0" class="format-group" data-format="other">
            <div class="format-group-header">
              <span class="format-badge">{{ t('libraryForms.importBook.skipped.title') }}</span>
              <span class="file-meta">{{ t('libraryForms.importBook.groups.count', { count: skippedFiles.length }) }}</span>
            </div>
            <p class="skipped-hint">{{ t('libraryForms.importBook.skipped.supported', { extensions: importExtensionList }) }}</p>
            <ul class="file-list">
              <li v-for="(filename, index) in skippedFiles" :key="`${filename}-${index}`" class="file-item">
                <p class="file-name">{{ filename }}</p>
              </li>
            </ul>
          </div>
        </section>

        <details v-if="hasConvertible" class="epub-advanced" data-testid="epub-advanced">
          <summary>{{ t('libraryForms.importBook.advanced') }}</summary>
          <label class="field">
            <span class="label">{{ t('libraryForms.importBook.convertTo') }}</span>
            <select class="input" :value="epubStrategy.preset" :disabled="submitting" @change="onPresetSelect">
              <option v-for="opt in epubPresetOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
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
        </details>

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
          <template v-if="completed || nothingToRetry">
            <button class="button" :class="{ primary: !readableId }" type="button" @click="onClose">
              {{ t('libraryForms.importBook.done') }}
            </button>
            <button v-if="readableId" class="button primary" type="button" @click="emit('read', readableId)">
              {{ t('libraryForms.importBook.startReading') }}
            </button>
          </template>
          <template v-else>
            <button class="button" type="button" :disabled="submitting" @click="onClose">{{ t('common.cancel') }}</button>
            <button class="button primary" type="submit" :disabled="submitting || files.length === 0">
              {{ submitLabel }}
            </button>
          </template>
        </div>
      </form>
    </section>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import BaseDialog from '@/components/BaseDialog.vue';
import ProgressBar from '@/components/ProgressBar.vue';
import { useImportBook, type ImportSubmitResult } from '@/features/library/composables/useImportBook';
import { canImport, importAccept, importExtensionList, importFormatOf, importFormatOrder, type ImportFormat } from '@/features/library/importFormats';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { hasFileTransfer, readDroppedFiles, readSelectedFiles } from '@/utils/file';
import { isMobileRuntime } from '@/providers/runtime';
import { getEpubImportStrategySetting } from '@/api/settings';
import type { EpubImportPreset } from '@/types/book';

import { useI18n } from '@/i18n';

const { t } = useI18n();

const epubPresetOptions = computed<{ value: EpubImportPreset; label: string }[]>(() => [
  { value: 'markdown', label: t('libraryForms.importBook.presetMarkdown') },
  { value: 'plain', label: t('libraryForms.importBook.presetPlain') },
  ...(hasEpub.value || epubStrategy.value.preset === 'images'
    ? [{ value: 'images' as const, label: t('libraryForms.importBook.presetImages') }]
    : [])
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
  read: [id: string];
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
  skippedFiles,
  submitting,
  cancelRequested,
  success,
  error,
  notice,
  epubStrategy,
  epubOverridden,
  progress,
  setEpubStrategy,
  showDefaultEpubStrategy,
  setBookFiles,
  setLocalPaths,
  submitFiles,
  submitLocalPaths,
  canRetry,
  nothingToRetry,
  retry,
  clearImportSelection,
  abort,
  reset
} = useImportBook();
const { fetchBooks } = useBookStore();
const { fetchFolders } = useFolderStore();
const { selectedShelf } = useShelvesStore();

const bookInput = ref<HTMLInputElement | null>(null);
const isDropTarget = ref(false);
const readableId = ref('');
const selectedFiles = ref<File[]>([]);
const stagedLocalPaths = ref<string[]>([]);

function epubReading(): string {
  if (epubStrategy.value.preset === 'images') {
    return epubOverridden.value
      ? t('libraryForms.importBook.groups.toPages')
      : t('libraryForms.importBook.groups.toPagesOrMarkdown');
  }
  return textReading();
}

function textReading(): string {
  return epubStrategy.value.preset === 'plain'
    ? t('libraryForms.importBook.groups.toPlain')
    : t('libraryForms.importBook.groups.toMarkdown');
}

function outcome(format: Exclude<ImportFormat, 'other'>): { original: string; reading: string } {
  switch (format) {
    case 'txt':
    case 'md':
      return { original: t('libraryForms.importBook.groups.asText'), reading: t('libraryForms.importBook.groups.readDirectly') };
    case 'pdf':
      return { original: t('libraryForms.importBook.groups.kept'), reading: t('libraryForms.importBook.groups.readDirectly') };
    case 'cbz':
      return { original: t('libraryForms.importBook.groups.kept'), reading: t('libraryForms.importBook.groups.toPages') };
    case 'epub':
      return { original: t('libraryForms.importBook.groups.kept'), reading: epubReading() };
    case 'fb2':
      return { original: t('libraryForms.importBook.groups.kept'), reading: textReading() };
    case 'file':
      return { original: t('libraryForms.importBook.groups.kept'), reading: t('libraryForms.importBook.groups.notReadable') };
  }
}

function groupLabel(format: ImportFormat): string {
  return format === 'file' ? t('libraryForms.importBook.groups.originalOnly') : format.toUpperCase();
}

const groups = computed(() =>
  importFormatOrder.flatMap((format) => {
    const items = files.value
      .map((item, index) => ({ ...item, index }))
      .filter((item) => importFormatOf(item.filename) === format);
    if (items.length === 0) return [];
    return [{ format, label: groupLabel(format), items, ...outcome(format) }];
  })
);

const hasEpub = computed(() => groups.value.some((group) => group.format === 'epub'));
const hasConvertible = computed(() => hasEpub.value || groups.value.some((group) => group.format === 'fb2'));

const showProgress = computed(() => submitting.value && progress.value.total > 1);
const completed = computed(() => Boolean(success.value) && files.value.length === 0 && !submitting.value);

const submitLabel = computed(() => {
  if (submitting.value) {
    return t('libraryForms.importBook.submitting');
  }
  return canRetry.value ? t('libraryForms.importBook.retry') : t('libraryForms.importBook.submit');
});

const progressText = computed(() =>
  t('libraryForms.importBook.progress', {
    current: progress.value.current,
    total: progress.value.total,
    filename: progress.value.filename
  })
);

function onBookFileChange(event: Event): void {
  const nextFiles = readSelectedFiles(event);
  stagedLocalPaths.value = [];
  selectedFiles.value = nextFiles;
  setBookFiles(nextFiles);
}

function onPresetSelect(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as EpubImportPreset;
  setEpubStrategy({ ...epubStrategy.value, preset: value });
}

function onIncludeDescriptionChange(event: Event): void {
  const target = event.target as HTMLInputElement;
  setEpubStrategy({ ...epubStrategy.value, include_description: target.checked });
}

async function hydrateEpubStrategy(): Promise<void> {
  try {
    showDefaultEpubStrategy(await getEpubImportStrategySetting());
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
  stagedLocalPaths.value = [];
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

  readableId.value = result.soleReadableId ?? '';

  if (result.successCount > 0) {
    await Promise.all([fetchBooks(), fetchFolders()]);
  }

  emit('imported', result);

  if (result.cancelled || result.failedCount > 0) {
    return;
  }

  clearImportedFiles();
}

function clearImportedFiles(): void {
  clearFileInputs();
  selectedFiles.value = [];
  stagedLocalPaths.value = [];
  clearImportSelection();
}

async function onSubmit(): Promise<void> {
  if (nothingToRetry.value) {
    return;
  }
  if (canRetry.value) {
    await finishImport(await retry());
  } else if (stagedLocalPaths.value.length > 0) {
    await finishImport(await submitLocalPaths(stagedLocalPaths.value, props.currentFolderPath));
  } else {
    await finishImport(await submitFiles(props.currentFolderPath));
  }
}

async function runLocalPathsImport(): Promise<void> {
  const paths = props.localPaths ?? [];
  if (paths.length === 0 || submitting.value) {
    return;
  }
  if (paths.some((path) => importFormatOf(path) === 'file' || !canImport(path))) {
    stagedLocalPaths.value = paths;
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
    stagedLocalPaths.value = [];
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
  max-height: calc(100vh / var(--app-zoom, 1) - var(--safe-area-block) - 32px);
  overflow: auto;
  padding: 16px;
  width: min(100%, 620px);
}

.import-modal.is-drop-target {
  border: 2px dashed var(--accent-strong);
  box-shadow: 0 0 0 3px rgb(var(--accent-rgb) / 0.18);
}

.import-notice {
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  border-radius: 10px;
  margin: 0;
  overflow-wrap: anywhere;
  padding: 10px 14px;
  white-space: pre-line;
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
  background: var(--surface);
  bottom: -16px;
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  margin-bottom: -16px;
  padding: 10px 0 16px;
  position: sticky;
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

.format-group {
  border-top: 1px solid var(--border);
  display: grid;
  gap: 6px;
  padding-top: 8px;
}

.format-group-header {
  align-items: center;
  display: flex;
  gap: 8px;
}

.format-badge {
  font-size: 12px;
  font-weight: 700;
}

.skipped-hint {
  font-size: 13px;
  margin: 0;
}

.format-outcome {
  display: grid;
  gap: 2px 12px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0;
}

.format-outcome dt {
  color: var(--muted);
  font-size: 12px;
}

.format-outcome dd {
  font-size: 13px;
  margin: 0;
}

.epub-advanced {
  display: grid;
  gap: 8px;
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
  overflow-wrap: anywhere;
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

@media (max-width: 720px) {
  .import-modal {
    width: 100%;
    max-height: calc(100vh / var(--app-zoom, 1) - var(--safe-area-block) - 20px);
    padding: 14px;
  }

  .actions {
    bottom: -14px;
    margin-bottom: -14px;
    padding-bottom: 14px;
  }
}
</style>
