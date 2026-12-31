<template>
  <section class="source-editor-page">
    <ConfirmModal
      :open="showDiscardConfirmation"
      :title="t('sources.page.discard.title')"
      :message="t('sources.page.discard.message')"
      :confirm-text="t('sources.page.discard.confirm')"
      :cancel-text="t('sources.page.discard.cancel')"
      @cancel="cancelLeave"
      @confirm="confirmLeave"
    />
    <ConfirmModal
      :open="showDiscardModal"
      :title="t('sources.page.discard.title')"
      :message="t('sources.page.discard.message')"
      :confirm-text="t('sources.page.discard.confirm')"
      :cancel-text="t('sources.page.discard.cancel')"
      @cancel="cancelPendingSource"
      @confirm="confirmPendingSource"
    />
    <ConfirmModal
      :open="showDeleteModal"
      :title="t('sources.page.deleteSource.title')"
      :confirm-text="t('sources.page.deleteSource.confirm')"
      variant="danger"
      :busy="deleting"
      @cancel="cancelDelete"
      @confirm="confirmDelete"
    >
      <p>{{ t('sources.page.deleteSource.question', { name: sourceDisplayName(pendingDeleteSourceId) }) }}</p>
      <p v-if="activeSourceId === pendingDeleteSourceId && isDirty" class="delete-warning" role="alert">{{ t('sources.page.deleteSource.dirtyWarning') }}</p>
      <p v-if="pendingDeleteIsArchive" class="delete-warning" role="alert" data-testid="delete-archive-warning">{{ t('sources.page.deleteSource.archiveWarning') }}</p>
      <p v-if="deleteError" class="delete-error" role="alert">{{ deleteError }}</p>
    </ConfirmModal>
    <SourceConversionModal
      :open="showConversionModal"
      :kind="conversionKind"
      :source-id="activeSourceId"
      :content="content"
      :busy="creating"
      :error="conversionError"
      @cancel="closeConversionModal"
      @create="submitConversion"
    />
    <ExternalImagesModal
      :step="externalImages.step.value"
      :image-count="externalImages.images.value.length"
      :sites="externalImages.sites.value"
      :processed="externalImages.processed.value"
      :queued="externalImages.queued.value"
      :current-host="externalImages.currentHost.value"
      :downloaded-count="externalImages.downloadedCount.value"
      :failures="externalImages.failures.value"
      :deletions="externalImages.deletions.value"
      :applying="externalImages.applying.value"
      :apply-error="externalImages.applyError.value"
      @close="externalImages.close"
      @download="externalImages.download"
      @retry="externalImages.retry"
      @choose="externalImages.chooseDeletion"
      @choose-all="externalImages.chooseDeletionForAll"
      @apply="externalImages.apply"
    />
    <ConfirmModal
      :open="pendingRenameChapterIndex !== null"
      :title="t('sources.page.renameChapter.title')"
      :confirm-text="t('sources.page.renameChapter.confirm')"
      :confirm-disabled="!pendingChapterTitle.trim()"
      @cancel="cancelRenameChapter"
      @confirm="confirmRenameChapter"
    >
      <form class="chapter-edit-form" @submit.prevent="confirmRenameChapter">
        <label>
          <span>{{ t('sources.page.renameChapter.titleLabel') }}</span>
          <input
            ref="chapterTitleInput"
            v-model="pendingChapterTitle"
            class="input"
            type="text"
            autocomplete="off"
          >
        </label>
      </form>
    </ConfirmModal>
    <ConfirmModal
      :open="pendingMergeChapterIndex !== null"
      :title="t('sources.page.mergeChapter.title')"
      :confirm-text="t('sources.page.mergeChapter.confirm')"
      variant="danger"
      @cancel="cancelMergeChapter"
      @confirm="confirmMergeChapter"
    >
      <p>{{ t('sources.page.mergeChapter.question', { title: pendingMergeChapterTitle }) }}</p>
    </ConfirmModal>
    <header class="source-editor-topbar">
      <button class="button" type="button" @click="requestLeave()">{{ t('sources.page.back') }}</button>

      <div class="topbar-title" :title="book?.title || bookId">{{ book?.title || bookId }}</div>
      <div class="topbar-sep">/</div>
      <div class="topbar-source" :title="activeSourceId || '-'">{{ activeSourceId ? sourceDisplayName(activeSourceId) : '-' }}</div>

      <div class="topbar-spacer"></div>

      <p v-if="downloadError" class="topbar-message download-error" role="alert">{{ downloadError }}</p>
      <button
        v-if="activeSourceId"
        class="button"
        type="button"
        data-testid="source-download"
        :disabled="downloading || isDirty"
        @click="downloadSource(bookId, activeSourceId)"
      >
        {{ downloading ? t('fileDownload.busy') : downloadLabel }}
      </button>

      <p v-if="isFileSource" class="topbar-message">{{ t('sources.fileSource.readOnly') }}</p>
      <template v-else-if="!isImagesSource">
        <p v-if="saveSuccess" class="topbar-message success" role="status">{{ saveSuccess }}</p>
        <p v-else-if="isDirty" class="topbar-message dirty">{{ t('sources.editor.dirty') }}</p>
        <p v-else class="topbar-message">{{ t('sources.editor.clean') }}</p>

        <button class="button primary" type="button" :disabled="disableSave" @click="onSave">
          {{ saving ? t('sources.page.saving') : isDirty ? t('sources.page.saveDirty') : t('sources.page.save') }}
        </button>
      </template>
      <p v-else class="topbar-message">{{ t('sources.pages.autosave') }}</p>
    </header>

    <nav class="mobile-pane-tabs" :aria-label="t('sources.page.panelsLabel')">
      <button type="button" :class="{ active: mobilePane === 'sources' }" @click="mobilePane = 'sources'">{{ t('sources.page.paneSources') }}</button>
      <button type="button" :class="{ active: mobilePane === 'editor' }" @click="mobilePane = 'editor'">{{ t('sources.page.paneEditor') }}</button>
      <button v-if="activeFormat === 'md'" type="button" :class="{ active: mobilePane === 'chapters' }" @click="mobilePane = 'chapters'">{{ t('sources.page.paneChapters') }}</button>
    </nav>

    <SplitterGroup
      direction="horizontal"
      as="div"
      auto-save-id="plainshelf-sources"
      :keyboard-resize-by="16"
      class="source-editor-workspace"
    >
      <SplitterPanel
        as="div"
        class="source-editor-sidebar"
        :class="{ 'mobile-active': mobilePane === 'sources' }"
        size-unit="px"
        :default-size="300"
        :min-size="240"
        :max-size="360"
      >
        <SourceList
          :sources="sources"
          :activeSourceId="activeSourceId"
          :currentSourceId="book?.current_source"
          :loading="listLoading || initialLoading"
          :creating="creating"
          @select="onSelectSource"
          @create="onCreateSource"
          @delete="onDeleteSource"
        />
      </SplitterPanel>

      <SplitterResizeHandle as="div" class="reka-resize-handle" :hit-area-margins="SOURCE_LIST_RESIZE_HIT_AREA_MARGINS" />

      <SplitterPanel as="main" class="source-editor-main" :class="{ 'mobile-active': mobilePane === 'editor' }">
        <div v-if="initialLoading" class="loading editor-loading">{{ t('sources.page.loading') }}</div>
        <div v-else-if="loadError" class="error source-error" role="alert">
          <p>{{ loadError }}</p>
          <button class="button" type="button" @click="fetchInitial">{{ t('common.retry') }}</button>
        </div>
        <PageListEditor
          v-else-if="isImagesSource && activeSourceId"
          :book-id="bookId"
          :source-id="activeSourceId"
          :initial-direction="activeSourceMeta?.page_direction ?? 'ltr'"
          :writes-enabled="writesEnabled"
          :is-current="activeSourceId === book?.current_source"
          :setting-current="settingCurrent"
          @changed="reloadSourceMeta"
          @set-current="onSetCurrentSource"
        />
        <div v-else-if="isFileSource && activeSourceId" class="file-source-notice" data-testid="file-source-notice">
          <p>{{ fileNotice }}</p>
          <button
            v-if="writesEnabled && canMakeFileCurrent && activeSourceId !== book?.current_source"
            class="button"
            type="button"
            :disabled="settingCurrent"
            @click="onSetCurrentSource"
          >
            {{ settingCurrent ? t('sources.editor.settingCurrent') : t('sources.editor.setCurrent') }}
          </button>
          <ArchiveDeriveForm
            v-if="derivableFormat && writesEnabled"
            :format="derivableFormat"
            :busy="creating"
            :error="deriveError"
            @derive="onDeriveFromOriginal"
          />
        </div>
        <template v-else>
          <div class="source-editor-toolbar">
            <p v-if="contentLoading" class="meta">{{ t('sources.editor.loading') }}</p>
            <p v-else-if="!activeSourceId" class="meta">{{ t('sources.editor.noSelection') }}</p>
            <template v-else>
              <SourceFormatActions
                :format="activeFormat"
                :disabled="isDirty || creating"
                :chapter-count="textChapterCount"
                @convert="onConvertSource"
              />
              <span v-if="activeSourceId === book?.current_source" class="current-badge">{{ t('sources.list.current') }}</span>
              <button
                v-else
                class="button"
                type="button"
                :disabled="settingCurrent"
                @click="onSetCurrentSource"
              >
                {{ settingCurrent ? t('sources.editor.settingCurrent') : t('sources.editor.setCurrent') }}
              </button>
              <button
                v-if="externalImageCount > 0"
                class="button"
                type="button"
                data-testid="external-images"
                :disabled="isDirty || saving || creating"
                @click="openExternalImages"
              >
                {{ t('sources.externalImages.button', { count: externalImageCount }) }}
              </button>
              <button
                class="button find-toggle"
                type="button"
                :aria-expanded="findOpen"
                :aria-controls="findOpen ? FIND_BAR_ID : undefined"
                @click="findOpen = !findOpen"
              >
                {{ t('sources.editor.find.toggle') }}
              </button>
            </template>
          </div>
          <SourceEditor
            ref="editorRef"
            v-model:find-open="findOpen"
            :modelValue="content"
            :sourceId="activeSourceId"
            :loading="contentLoading"
            :saving="saving"
            :error="editorError"
            :find-bar-id="FIND_BAR_ID"
            :viewRange="editorViewRange"
            :focused="editorFocused"
            :format="activeFormat"
            @document-edit="onDocumentEdit"
          />
        </template>
      </SplitterPanel>

      <template v-if="activeFormat === 'md'">
        <SplitterResizeHandle as="div" class="reka-resize-handle outline-resize" :hit-area-margins="SOURCE_LIST_RESIZE_HIT_AREA_MARGINS" />
        <SplitterPanel
          as="div"
          class="source-editor-outline"
          :class="{ 'mobile-active': mobilePane === 'chapters' }"
          size-unit="px"
          :default-size="300"
          :min-size="220"
          :max-size="380"
        >
          <ChapterOutline
            :sections="markdownSections"
            :focused="editorFocused"
            :activeSectionIndex="activeEditorSection?.index ?? null"
            :disabled="saving || contentLoading"
            @insert="insertChapter"
            @show-all="showWholeSource"
            @select="selectEditorSection"
            @rename="openRenameChapter"
            @remove="openMergeChapter"
          />
        </SplitterPanel>
      </template>
    </SplitterGroup>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { SplitterGroup, SplitterPanel, SplitterResizeHandle } from 'reka-ui';
import ConfirmModal from '@/components/ConfirmModal.vue';
import { useBookActions } from '@/composables/useBookActions';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useDownloadLabel } from '@/composables/useDownloadLabel';
import { useSafeBackNavigation } from '@/composables/useSafeBackNavigation';
import { useUnsavedChangesGuard } from '@/composables/useUnsavedChangesGuard';
import { useWriteAccess } from '@/composables/useWriteAccess';
import {
  buildMarkdownEditorSections,
  findMarkdownEditorSection,
  type MarkdownEditorSection
} from '@/utils/markdownChapters';
import ArchiveDeriveForm from '@/features/sources/components/ArchiveDeriveForm.vue';
import ChapterOutline from '@/features/sources/components/ChapterOutline.vue';
import ExternalImagesModal from '@/features/sources/components/ExternalImagesModal.vue';
import PageListEditor from '@/features/sources/components/PageListEditor.vue';
import SourceConversionModal, {
  type SourceConversionKind
} from '@/features/sources/components/SourceConversionModal.vue';
import SourceEditor from '@/features/sources/components/SourceEditor.vue';
import SourceFormatActions from '@/features/sources/components/SourceFormatActions.vue';
import SourceList from '@/features/sources/components/SourceList.vue';
import { useExternalImages } from '@/features/sources/composables/useExternalImages';
import { useSourceEditorSession } from '@/features/sources/composables/useSourceEditorSession';
import type {
  SourceDocumentEdit,
  SourceEditorHandle,
  SourceEditorViewRange
} from '@/features/sources/types/editorAdapter';
import {
  insertChapterEdit,
  mergeChapterEdit,
  renameChapterEdit,
  type SourceTextEdit
} from '@/features/sources/utils/chapterEdits';
import { useI18n } from '@/i18n';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import {
  isArchiveFormat, isFB2File, isFileFormat, isReadableFormat, originalFileName,
  type DerivableFormat, type DeriveSourceOptions
} from '@/types/source';
import { findExternalImages } from '@/features/sources/utils/externalImages';
import { countTextChapters } from '@/features/sources/utils/sourceConversions';
import { sourceLabel } from '@/utils/sourceLabel';

const { t } = useI18n();

type PendingSourceTransition =
  | { kind: 'select'; sourceId: string }
  | { kind: 'create' };

// Reka UI 2.10.5 SplitterResizeHandle re-registers when watched hitAreaMargins changes, including during a drag.
const SOURCE_LIST_RESIZE_HIT_AREA_MARGINS = { coarse: 12, fine: 6 };
const FIND_BAR_ID = 'source-editor-find-bar';

const { writesEnabled } = useWriteAccess();
const route = useRoute();
const bookId = computed(() => String(route.params.bookId));
const { goBack } = useSafeBackNavigation(() => `/books/${bookId.value}`);
const session = useSourceEditorSession(() => bookId.value, () => writesEnabled.value);
const {
  book,
  sources,
  activeSourceId,
  content,
  savedContent,
  initialLoading,
  listLoading,
  contentLoading,
  saving,
  creating,
  deleting,
  settingCurrent,
  loadError,
  editorError,
  saveSuccess,
  deleteError,
  conversionError,
  deriveError,
  deriveFromOriginal,
  activeSourceMeta,
  activeFormat,
  isDirty,
  disableSave,
  fetchInitial,
  loadSource,
  reloadSourceMeta,
  reloadAfterImages,
  save: saveSource,
  setCurrentSource: onSetCurrentSource,
  createSource,
  createDerivedSource,
  deleteSource
} = session;

const { downloading, actionError: downloadError, downloadSource } = useBookActions();
const { downloadLabel } = useDownloadLabel();

const editorRef = ref<SourceEditorHandle | null>(null);
const {
  showDiscardConfirmation,
  requestLeave,
  cancelLeave,
  confirmLeave
} = useUnsavedChangesGuard(isDirty, { goBack, beforeCheck: flushEditorDocument });
const mobilePane = ref<'sources' | 'editor' | 'chapters'>('editor');
const findOpen = ref(false);
const pendingTransition = ref<PendingSourceTransition | null>(null);
const showDiscardModal = computed(() => pendingTransition.value !== null);
const showDeleteModal = ref(false);
const pendingDeleteSourceId = ref('');

function sourceDisplayName(id: string): string {
  return sourceLabel(sources.value.find((source) => source.id === id), id);
}
const showConversionModal = ref(false);
const conversionKind = ref<SourceConversionKind>('manual-md');
const pendingRenameChapterIndex = ref<number | null>(null);
const pendingChapterTitle = ref('');
const chapterTitleInput = ref<HTMLInputElement | null>(null);
const pendingMergeChapterIndex = ref<number | null>(null);
const isChapterFocused = ref(false);
const caretOffset = ref(0);

const isImagesSource = computed(() => activeSourceMeta.value?.format === 'images');
const isFileSource = computed(() => isFileFormat(activeSourceMeta.value?.format));
const isArchiveSource = computed(() => isArchiveFormat(activeSourceMeta.value?.format));
const derivableFormat = computed<DerivableFormat | null>(() => {
  const format = activeSourceMeta.value?.format;
  if (isArchiveFormat(format)) return format;
  return format === 'file' && isFB2File(originalFileName(content.value) ?? '') ? 'fb2' : null;
});
const fileNotice = computed(() => {
  if (isArchiveSource.value) return t('sources.fileSource.archiveNotice');
  return derivableFormat.value === 'fb2' ? t('sources.fileSource.fb2Notice') : t('sources.fileSource.notice');
});
const canMakeFileCurrent = computed(() =>
  isReadableFormat(activeSourceMeta.value?.format)
  || (!isArchiveSource.value && !sources.value.some((source) => isReadableFormat(source.format)))
);
const pendingDeleteIsArchive = computed(() =>
  isArchiveFormat(sources.value.find((source) => source.id === pendingDeleteSourceId.value)?.format)
);
const textChapterCount = computed(() => (activeFormat.value === 'txt' ? countTextChapters(content.value) : 0));
const externalImages = useExternalImages(() => void reloadAfterImages());
const canFetchImages = getPlatformCapabilities().shelves?.browserStorage !== true;
const externalImageCount = computed(() =>
  canFetchImages && writesEnabled.value && activeFormat.value === 'md'
    ? findExternalImages(savedContent.value).length
    : 0
);
const markdownSections = computed(() =>
  activeFormat.value === 'md'
    ? buildMarkdownEditorSections(content.value)
    : []
);
const chapterHeadings = computed(() =>
  markdownSections.value.flatMap((section) => section.heading ? [section.heading] : [])
);
const hasMarkdownChapters = computed(() =>
  markdownSections.value.some((section) => section.kind === 'chapter')
);
const activeEditorSection = computed(() => {
  if (!isChapterFocused.value || !hasMarkdownChapters.value) return null;
  return findMarkdownEditorSection(markdownSections.value, caretOffset.value, 'forward');
});
const editorFocused = computed(() => activeEditorSection.value !== null);
const editorViewRange = computed<SourceEditorViewRange | null>(() => {
  const section = activeEditorSection.value;
  return section
    ? { startOffset: section.startOffset, endOffset: section.endOffset }
    : null;
});
const pendingMergeChapterTitle = computed(() => {
  const index = pendingMergeChapterIndex.value;
  return index === null ? '' : chapterHeadings.value[index]?.title ?? '';
});

useDocumentTitle(() => [t('sources.page.title'), book.value?.title, t('app.name')]);

async function selectSource(sourceId: string): Promise<void> {
  await loadSource(sourceId);
  if (activeSourceId.value === sourceId) mobilePane.value = 'editor';
}

async function onSelectSource(sourceId: string): Promise<void> {
  if (sourceId === activeSourceId.value) return;
  flushEditorDocument();
  if (isDirty.value) {
    pendingTransition.value = { kind: 'select', sourceId };
    return;
  }
  await selectSource(sourceId);
}

function cancelPendingSource(): void {
  pendingTransition.value = null;
}

async function confirmPendingSource(): Promise<void> {
  const transition = pendingTransition.value;
  pendingTransition.value = null;
  if (!transition) return;
  if (transition.kind === 'create') {
    await doCreateSource();
  } else if (transition.sourceId !== activeSourceId.value) {
    await selectSource(transition.sourceId);
  }
}

async function onCreateSource(): Promise<void> {
  if (!writesEnabled.value) return;
  flushEditorDocument();
  if (isDirty.value) {
    pendingTransition.value = { kind: 'create' };
    return;
  }
  await doCreateSource();
}

async function doCreateSource(): Promise<void> {
  if (await createSource()) mobilePane.value = 'editor';
}

async function onSave(): Promise<void> {
  flushEditorDocument();
  await saveSource();
}

async function onDeriveFromOriginal(options: DeriveSourceOptions): Promise<void> {
  if (!activeSourceId.value) return;
  if (await deriveFromOriginal(activeSourceId.value, options)) mobilePane.value = 'editor';
}

async function onConvertSource(kind: SourceConversionKind): Promise<void> {
  flushEditorDocument();
  conversionKind.value = kind;
  conversionError.value = '';
  showConversionModal.value = true;
}

function openExternalImages(): void {
  flushEditorDocument();
  if (isDirty.value || !activeSourceId.value) return;
  externalImages.open({
    bookId: bookId.value,
    sourceId: activeSourceId.value,
    content: savedContent.value
  });
}

function closeConversionModal(): void {
  if (creating.value) return;
  showConversionModal.value = false;
  conversionError.value = '';
}

async function submitConversion(payload: {
  content: string;
  format: 'txt' | 'md';
  comment: string;
  setCurrent: boolean;
}): Promise<void> {
  if (await createDerivedSource(payload)) {
    showConversionModal.value = false;
    mobilePane.value = 'editor';
  }
}

function showWholeSource(): void {
  isChapterFocused.value = false;
}

function resetEditorView(): void {
  isChapterFocused.value = false;
  caretOffset.value = 0;
}

function selectEditorSection(section: MarkdownEditorSection): void {
  if (!hasMarkdownChapters.value) return;
  isChapterFocused.value = true;
  caretOffset.value = section.startOffset;
  mobilePane.value = 'editor';
  void nextTick(() => editorRef.value?.focusAndSelect(section.startOffset, section.startOffset));
}

function onDocumentEdit(edit: SourceDocumentEdit): void {
  content.value = edit.value;
  caretOffset.value = edit.selectionEnd;
}

function flushEditorDocument(): void {
  editorRef.value?.flushDocument();
}

function applyEdit(edit: SourceTextEdit, focus = true): void {
  const editor = editorRef.value;
  if (!editor) return;
  if (focus) editor.replaceRange(edit.start, edit.end, edit.replacement);
  else editor.replaceRangeQuietly(edit.start, edit.end, edit.replacement);
}

function insertChapter(): void {
  const editor = editorRef.value;
  if (!editor) return;
  flushEditorDocument();
  applyEdit(insertChapterEdit(content.value, editor.getCurrentParagraphStart()));
  mobilePane.value = 'editor';
}

async function openRenameChapter(index: number): Promise<void> {
  flushEditorDocument();
  const heading = chapterHeadings.value[index];
  if (!heading) return;
  pendingRenameChapterIndex.value = index;
  pendingChapterTitle.value = heading.title;
  await nextTick();
  await nextTick();
  chapterTitleInput.value?.focus();
  chapterTitleInput.value?.select();
}

function cancelRenameChapter(): void {
  pendingRenameChapterIndex.value = null;
  pendingChapterTitle.value = '';
}

function confirmRenameChapter(): void {
  const index = pendingRenameChapterIndex.value;
  const title = pendingChapterTitle.value.trim();
  if (index === null || !title) return;
  flushEditorDocument();
  const heading = chapterHeadings.value[index];
  if (heading) {
    const renamesActiveChapter = activeEditorSection.value?.headingIndex === index;
    applyEdit(renameChapterEdit(content.value, heading, title), renamesActiveChapter);
  }
  cancelRenameChapter();
}

function openMergeChapter(index: number): void {
  flushEditorDocument();
  if (chapterHeadings.value[index]) pendingMergeChapterIndex.value = index;
}

function cancelMergeChapter(): void {
  pendingMergeChapterIndex.value = null;
}

function confirmMergeChapter(): void {
  const index = pendingMergeChapterIndex.value;
  if (index === null) return;
  flushEditorDocument();
  const heading = chapterHeadings.value[index];
  if (heading) applyEdit(mergeChapterEdit(content.value, heading), false);
  cancelMergeChapter();
}

function onDeleteSource(sourceId: string): void {
  if (!writesEnabled.value) return;
  pendingDeleteSourceId.value = sourceId;
  deleteError.value = '';
  showDeleteModal.value = true;
}

function cancelDelete(): void {
  showDeleteModal.value = false;
  pendingDeleteSourceId.value = '';
  deleteError.value = '';
}

async function confirmDelete(): Promise<void> {
  const sourceId = pendingDeleteSourceId.value;
  if (!sourceId) return;
  if (await deleteSource(sourceId)) cancelDelete();
}

watch(activeSourceId, (sourceId, previousSourceId) => {
  if (sourceId !== previousSourceId) resetEditorView();
});

watch(
  bookId,
  () => {
    pendingTransition.value = null;
    showDeleteModal.value = false;
    pendingDeleteSourceId.value = '';
    showConversionModal.value = false;
    externalImages.close();
    pendingRenameChapterIndex.value = null;
    pendingMergeChapterIndex.value = null;
    resetEditorView();
    mobilePane.value = 'editor';
    void fetchInitial();
  },
  { immediate: true }
);
</script>

<style scoped>
.source-editor-page {
  height: calc(100vh / var(--app-zoom, 1));
  width: calc(100vw / var(--app-zoom, 1));
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px)
    env(safe-area-inset-left, 0px);
  display: flex;
  flex-direction: column;
  background: var(--surface);
}

.source-editor-topbar {
  height: 56px;
  flex-shrink: 0;
  min-width: 0;
  box-sizing: border-box;
  padding: 0 16px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  align-items: center;
  gap: 12px;
}

.topbar-title,
.topbar-source {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.topbar-title {
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.topbar-sep {
  color: var(--muted);
}

.topbar-source {
  color: var(--muted);
  max-width: min(36vw, 360px);
}

.topbar-spacer {
  flex: 1;
}

.topbar-message {
  margin: 0;
  color: var(--muted);
}

.topbar-message.dirty {
  color: var(--warning-text);
}

.topbar-message.download-error {
  color: var(--danger-text);
}

.topbar-message.success {
  color: var(--success-text);
}

.mobile-pane-tabs {
  display: none;
}

.source-editor-workspace {
  flex: 1;
  min-height: 0;
  min-width: 0;
  box-sizing: border-box;
  display: flex;
  overflow: hidden;
}

.source-editor-sidebar {
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
}

.source-editor-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.source-editor-outline {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.source-error {
  margin: 12px;
  display: grid;
  gap: 10px;
}

.source-error p {
  margin: 0;
}

.source-error .button {
  justify-self: start;
}

.editor-loading {
  margin: 12px;
}

.source-editor-toolbar {
  flex-shrink: 0;
  min-height: 46px;
  box-sizing: border-box;
  padding: 6px 12px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.source-editor-toolbar p {
  margin: 0;
}

.source-editor-toolbar :deep(.button) {
  box-sizing: border-box;
  height: 32px;
  padding: 0 12px;
}

.current-badge {
  font-size: 12px;
  font-weight: 600;
  color: var(--success-text);
  background: var(--success-soft);
  border: 1px solid var(--success-border);
  border-radius: 10px;
  padding: 2px 8px;
}

.file-source-notice {
  margin: 12px;
  display: grid;
  gap: 10px;
  justify-items: start;
}

.file-source-notice p {
  margin: 0;
}

.delete-error {
  color: var(--danger-text);
  margin-top: 8px;
}

.delete-warning {
  color: var(--warning-text);
  margin-top: 8px;
}

.chapter-edit-form label {
  display: grid;
  gap: 7px;
}

.chapter-edit-form span {
  color: var(--text);
  font-weight: 700;
}

@media (max-width: 900px) {
  .source-editor-topbar {
    height: auto;
    min-height: 56px;
    padding: 8px 12px;
    flex-wrap: wrap;
    row-gap: 4px;
  }

  .topbar-title {
    max-width: 40%;
  }

  .topbar-source {
    flex: 1 1 0;
    max-width: none;
  }

  .topbar-spacer {
    flex-basis: 100%;
  }

  .topbar-message {
    flex: 1 1 0;
    min-width: 0;
  }

  .topbar-message.download-error {
    flex-basis: 100%;
  }

  .source-editor-workspace {
    flex-direction: column;
  }

  .source-editor-toolbar {
    flex-wrap: nowrap;
    overflow-x: auto;
    scroll-padding-inline: 12px 96px;
    scrollbar-width: none;
  }

  .source-editor-toolbar > * {
    flex-shrink: 0;
    white-space: nowrap;
  }

  .source-editor-toolbar > :nth-last-child(2) {
    margin-right: 16px;
  }

  .find-toggle {
    box-shadow:
      8px 0 0 12px var(--surface),
      -8px 0 8px 8px var(--surface);
    margin-left: auto;
    position: sticky;
    right: 0;
  }

  .mobile-pane-tabs {
    display: flex;
    border-bottom: 1px solid var(--border);
    background: var(--surface-subtle);
  }

  .mobile-pane-tabs button {
    flex: 1;
    border: 0;
    background: transparent;
    padding: 9px;
  }

  .mobile-pane-tabs button.active {
    color: var(--accent);
    box-shadow: inset 0 -2px var(--accent);
  }

  .source-editor-sidebar,
  .source-editor-main,
  .source-editor-outline {
    display: none;
    width: 100% !important;
    max-width: none !important;
    flex: 1 1 auto !important;
  }

  .source-editor-sidebar.mobile-active,
  .source-editor-main.mobile-active,
  .source-editor-outline.mobile-active {
    display: flex;
  }

  .reka-resize-handle {
    display: none;
  }
}
</style>
