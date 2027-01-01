<template>
  <section class="detail-shell">
    <div class="detail-container">
      <MoveBooksModal
        v-if="!readOnly"
        :open="!!moveTarget"
        :count="1"
        :title="t('bookDetail.move.title')"
        :options="moveFolderOptions"
        :busy="moving"
        :error="actionError"
        @cancel="cancelMove"
        @submit="submitMove"
      />
      <MoveBooksModal
        v-if="!readOnly"
        :open="!!copyTarget"
        :count="1"
        :title="t('bookDetail.copy.title')"
        :options="copyFolderOptions"
        :busy="copying"
        :busy-label="t('bookDetail.copy.copying')"
        :confirm-label="t('bookDetail.copy.confirm')"
        :error="actionError"
        @cancel="cancelCopy"
        @submit="submitCopy"
      />
      <TransferBookModal
        v-if="!readOnly"
        :open="!!transferTarget"
        :book-title="transferTarget?.title || id"
        :busy="transferring"
        :started="transferStarted"
        :finished="transferFinished"
        :status="transferStatus"
        :percentage="transferPercentage"
        :error="transferError"
        @close="onTransferClose"
        @submit="submitTransfer"
      />
      <DeleteModal
        :open="!!deleteTarget"
        :item-name="deleteTarget?.title || id"
        trash
        :busy="deleting"
        @cancel="cancelDelete"
        @confirm="confirmDelete"
      />
      <MetaEditorModal
        v-if="!readOnly"
        :open="metadataEditorOpen"
        :book-id="id"
        @close="closeMetadataEditor"
        @dirty-change="metadataEditorDirty = $event"
        @saved="onMetadataSaved"
      />
      <ConfirmModal
        v-if="!readOnly"
        :open="!!importNoteTarget"
        variant="danger"
        :title="t('bookDetail.importNote.confirm.title')"
        :confirm-text="t('bookDetail.importNote.confirm.confirm')"
        :busy="removingImportNote"
        @cancel="cancelRemoveImportNote"
        @confirm="confirmRemoveImportNote"
      >
        <p>{{ t('bookDetail.importNote.confirm.message') }}</p>
        <p v-if="importNoteError" class="import-note-error" role="alert">{{ importNoteError }}</p>
      </ConfirmModal>
      <ConfirmModal
        :open="showMetadataLeaveConfirmation"
        :title="t('libraryForms.editBook.discard.title')"
        :message="t('libraryForms.editBook.discard.message')"
        :confirm-text="t('libraryForms.editBook.discard.confirm')"
        :cancel-text="t('libraryForms.editBook.discard.cancel')"
        @cancel="cancelMetadataLeave"
        @confirm="confirmMetadataLeave"
      />

      <div v-if="showImportedMessage" class="loading detail-notice" role="status">
        {{ t('bookDetail.messages.imported') }}
      </div>
      <div v-if="showSavedMessage" class="loading detail-notice" role="status">
        {{ t('bookDetail.messages.saved') }}
      </div>
      <div v-if="showCopiedMessage" class="loading detail-notice" role="status">
        {{ t('bookDetail.messages.copied') }}
      </div>
      <div v-if="loading" class="loading detail-notice">{{ t('bookDetail.loading') }}</div>
      <div v-else-if="error" class="error detail-error" role="alert">
        <p>{{ error }}</p>
        <button class="button" type="button" @click="fetchDetail">{{ t('common.retry') }}</button>
      </div>

      <article v-else-if="book" class="detail-panel">
        <div class="detail-cover-col">
          <BookCover
            :key="book.id"
            :book-id="book.id"
            :title="book.title"
            :authors="book.authors"
            :cover-url="book.cover_url"
            :series-index="book.series?.index"
            :read-only="readOnly"
            :page-source-id="currentSource?.page_list ? currentSource.id : ''"
            :pages="currentSource?.page_list?.pages"
            :pdf-source-id="currentSource?.format === 'pdf' ? currentSource.id : ''"
            @cover-changed="onCoverChanged"
          />
        </div>

        <BookDetail
          :book="book"
          :progress="progress"
          :current-source="currentSource"
          :chapters="chapters"
          :read-only="readOnly"
          :removing-import-note="removingImportNote"
          @select-chapter="readBook"
          @remove-import-note="requestRemoveImportNote"
        >
          <template #reading>
            <section
              class="reading-card"
              :aria-label="fileOnly ? t('bookDetail.fileOnly.sectionLabel') : t('bookDetail.progress.sectionLabel')"
            >
              <div v-if="fileOnly" class="reading-status" data-testid="file-only-note">
                <p class="progress-status">{{ t('bookDetail.fileOnly.title') }}</p>
                <p class="progress-device-note">{{ t('bookDetail.fileOnly.hint') }}</p>
              </div>
              <div v-else class="reading-status">
                <div class="progress-copy">
                  <div>
                    <p class="progress-eyebrow">{{ t('bookDetail.progress.eyebrow') }}</p>
                    <p class="progress-status">{{ readingStatusLabel }}</p>
                  </div>
                  <strong class="progress-percent">{{ readingPercent }}%</strong>
                </div>
                <ProgressBar
                  :value="readingPercent"
                  :label="t('bookDetail.progress.label', { percent: readingPercent })"
                />
                <p class="progress-device-note" data-testid="progress-device-note">
                  {{ t('bookDetail.progress.deviceOnly') }}
                </p>
              </div>
              <p v-if="externalOpenNote" class="progress-device-note" data-testid="external-open-note">
                {{ externalOpenNote }}
              </p>

              <div class="primary-actions">
                <button
                  v-if="!fileOnly"
                  class="button primary read-button"
                  type="button"
                  :disabled="restartingRead"
                  @click="onReadClick"
                >
                  {{ readingActionLabel }}
                </button>
                <button
                  v-if="epubOriginal"
                  class="button"
                  type="button"
                  data-testid="open-epub-original"
                  :disabled="isOpeningExternally(id, epubOriginal.id)"
                  @click="openExternally(id, epubOriginal.id)"
                >
                  {{ t('externalOpen.openEpub') }}
                </button>
                <button
                  v-if="viewableEpub"
                  class="button"
                  type="button"
                  data-testid="view-epub-original"
                  @click="viewEpubOriginal(viewableEpub.id)"
                >
                  {{ t('bookDetail.actions.viewEpub') }}
                </button>
                <BookDownloadMenu
                  :sources="sources"
                  :current-source-id="currentSource?.id ?? book.current_source ?? ''"
                  :downloading="downloading"
                  :primary="fileOnly"
                  @download-current="downloadBook(book)"
                  @download-source="downloadSource(id, $event)"
                  @download-package="downloadBookPackage(id)"
                />
                <button
                  v-if="showOfflineDownloadButton"
                  class="button"
                  type="button"
                  :disabled="offlineDownloadDisabled"
                  @click="onOfflineDownloadClick"
                >
                  {{ offlineDownloadButtonLabel }}
                </button>

                <button
                  v-if="!readOnly"
                  class="button"
                  type="button"
                  @click="openMetadataEditor"
                >
                  {{ t('bookDetail.actions.edit') }}
                </button>

                <DropdownMenuRoot v-if="showManagementMenu">
                  <DropdownMenuTrigger class="button more-trigger" type="button">
                    {{ t('bookDetail.actions.more') }}
                    <span aria-hidden="true">···</span>
                  </DropdownMenuTrigger>
                  <DropdownMenuPortal>
                    <DropdownMenuContent class="reka-menu detail-actions-menu" align="end" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
                      <DropdownMenuItem
                        v-if="!readOnly"
                        class="reka-menu-item"
                        @select="goEditSources"
                      >
                        {{ t('bookDetail.actions.editSources') }}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        v-if="!readOnly && currentSource"
                        class="reka-menu-item"
                        :disabled="refreshingStats"
                        @select="onRefreshStats"
                      >
                        {{ refreshingStats ? t('bookDetail.actions.updatingStats') : t('bookDetail.actions.updateStats') }}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        v-if="canOpenBookFolder"
                        class="reka-menu-item"
                        @select="openBookFolder(id)"
                      >
                        {{ t('bookDetail.actions.openFolder') }}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        v-if="!readOnly"
                        class="reka-menu-item"
                        @select="onRequestCopy"
                      >
                        {{ t('bookDetail.actions.copyTo') }}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        v-if="!readOnly"
                        class="reka-menu-item"
                        @select="onRequestMove"
                      >
                        {{ t('bookDetail.actions.moveTo') }}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        v-if="outgoingCopyEnabled && hasTransferDestinations"
                        class="reka-menu-item"
                        @select="onRequestTransfer"
                      >
                        {{ t('bookDetail.actions.transferTo') }}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator v-if="!readOnly" class="detail-menu-separator" />
                      <DropdownMenuItem
                        v-if="!readOnly"
                        class="reka-menu-item detail-menu-danger"
                        :disabled="deleting"
                        @select="onRequestDelete"
                      >
                        {{ deleting ? t('bookDetail.actions.movingToTrash') : t('bookDetail.actions.moveToTrash') }}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenuPortal>
                </DropdownMenuRoot>
              </div>

              <div v-if="actionError" ref="actionErrorBox" class="error detail-error" role="alert">
                <p>{{ actionError }}</p>
                <button class="button" type="button" @click="dismissActionError">
                  {{ t('bookDetail.actions.dismiss') }}
                </button>
              </div>
              <div v-if="downloadPromptOpen" ref="downloadPrompt" class="download-prompt" role="status">
                <p>
                  {{ offlineCopyReadable
                    ? t('bookDetail.messages.downloadFinished')
                    : t('bookDetail.messages.downloadRequired') }}
                </p>
                <button
                  v-if="offlineCopyReadable"
                  class="button primary"
                  type="button"
                  @click="readBook(requestedSection)"
                >
                  {{ readingActionLabel }}
                </button>
                <button
                  v-else
                  class="button primary"
                  type="button"
                  :disabled="offlineDownloadDisabled"
                  @click="startOfflineDownload"
                >
                  {{ offlineDownloadButtonLabel }}
                </button>
              </div>
              <p v-if="offlineDownloadError" ref="offlineDownloadErrorBox" class="offline-download-error" role="alert">
                {{ offlineDownloadError }}
              </p>
            </section>
          </template>
        </BookDetail>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from 'reka-ui';
import BookCover from '@/features/library/components/BookCover.vue';
import BookDownloadMenu from '@/features/library/components/BookDownloadMenu.vue';
import BookDetail from '@/features/library/components/BookDetail.vue';
import MetaEditorModal from '@/components/metadataEditor/MetaEditorModal.vue';
import DeleteModal from '@/components/DeleteModal.vue';
import ConfirmModal from '@/components/ConfirmModal.vue';
import MoveBooksModal from '@/features/library/components/MoveBooksModal.vue';
import TransferBookModal from '@/features/library/components/TransferBookModal.vue';
import ProgressBar from '@/components/ProgressBar.vue';
import { useBookActions } from '@/composables/useBookActions';
import { useExternalOpen } from '@/composables/useExternalOpen';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useBookDetail } from '@/features/library/composables/useBookDetail';
import { getReadingAction, resolveReadingPercent } from '@/features/library/utils/bookDetail';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useOfflineDownload } from '@/features/library/composables/useOfflineDownload';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useSafeBackNavigation } from '@/composables/useSafeBackNavigation';
import { useUnsavedChangesGuard } from '@/composables/useUnsavedChangesGuard';
import { bookshelfWriter, getBookshelfProvider } from '@/providers';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import { booksRouteForFolderPath, getFolderPath } from '@/utils/folders';
import { useI18n } from '@/i18n';
import { isBookNsfw, type Book } from '@/types/book';
import { isReadableFormat } from '@/types/source';
import { resolveReadingFormat } from '@/utils/bookFormat';
import { SAFE_AREA_PADDING } from '@/utils/safeArea';

const route = useRoute();
const router = useRouter();
const id = computed(() => String(route.params.id));
const showImportedMessage = computed(() => route.query.imported === '1');
const metadataSaved = ref(false);
const showSavedMessage = computed(() => route.query.saved === '1' || metadataSaved.value);
const showCopiedMessage = computed(() => route.query.copied === '1');
const { writesEnabled, outgoingCopyEnabled } = useWriteAccess();
const readOnly = computed(() => !writesEnabled.value);
const { t } = useI18n();

const {
  book,
  progress,
  progressContentLength,
  currentSource,
  sources,
  chapters,
  loading,
  error,
  fetchDetail
} = useBookDetail(() => id.value);

const importNoteTarget = ref<{ bookID: string; sourceID: string } | null>(null);
const removingImportNote = ref(false);
const importNoteError = ref('');

function requestRemoveImportNote(): void {
  const sourceID = currentSource.value?.id;
  if (!sourceID) return;

  importNoteError.value = '';
  importNoteTarget.value = { bookID: id.value, sourceID };
}

function cancelRemoveImportNote(): void {
  if (removingImportNote.value) return;
  importNoteTarget.value = null;
}

async function confirmRemoveImportNote(): Promise<void> {
  const target = importNoteTarget.value;
  if (!target || removingImportNote.value) return;

  removingImportNote.value = true;
  importNoteError.value = '';
  try {
    await bookshelfWriter().deleteSourceComment(target.bookID, target.sourceID);
    await fetchDetail();
    importNoteTarget.value = null;
  } catch (err) {
    importNoteError.value = err instanceof Error && err.message.trim().length > 0
      ? err.message
      : t('bookDetail.importNote.removeFailed');
  } finally {
    removingImportNote.value = false;
  }
}

const {
  downloading,
  actionError,
  deleteTarget,
  deleting,
  moveTarget,
  moving,
  moveFolderOptions,
  copyTarget,
  copying,
  copyFolderOptions,
  transferTarget,
  transferMode,
  transferStatus,
  transferPercentage,
  transferError,
  transferStarted,
  transferring,
  transferFinished,
  requestTransfer,
  cancelTransfer,
  submitTransfer,
  canOpenBookFolder,
  goRead,
  openBookFolder,
  downloadBook,
  downloadSource,
  downloadBookPackage,
  requestMove,
  cancelMove,
  submitMove,
  requestCopy,
  cancelCopy,
  submitCopy,
  requestDelete,
  cancelDelete,
  confirmDelete,
  dismissActionError
} = useBookActions({
  onDeleted: (deleted) => {
    void router.push(booksRouteForFolderPath(getFolderPath(deleted)));
  },
  onMoved: () => {
    void fetchDetail();
  },
  onCopied: (copy) => {
    void router.push({ path: `/books/${copy.id}`, query: { copied: '1' } });
  }
});

const actionErrorBox = useTemplateRef<HTMLElement>('actionErrorBox');
const downloadPrompt = useTemplateRef<HTMLElement>('downloadPrompt');
const offlineDownloadErrorBox = useTemplateRef<HTMLElement>('offlineDownloadErrorBox');

function reveal(box: HTMLElement | null): void {
  box?.scrollIntoView({ block: 'nearest' });
}

watch(actionErrorBox, reveal);
watch(downloadPrompt, reveal);
watch(offlineDownloadErrorBox, reveal);

function readBook(...section: [index?: number]): void {
  goRead(id.value, ...section);
  reveal(downloadPrompt.value);
}

const {
  alwaysOpensCopy,
  opensPdfExternally,
  opensEpubExternally,
  openExternally,
  isOpeningExternally
} = useExternalOpen();
const newestEpub = computed(() =>
  sources.value
    .filter((source) => source.format === 'epub')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .at(0)
);
const epubOriginal = computed(() => (opensEpubExternally.value ? newestEpub.value : undefined));
const viewableEpub = computed(() =>
  getPlatformCapabilities().viewsEpubOriginals && !opensEpubExternally.value ? newestEpub.value : undefined
);

function viewEpubOriginal(sourceId: string): void {
  void router.push({ name: 'epub-original', params: { bookId: id.value, sourceId } });
}

const fileOnly = computed(
  () => !isReadableFormat(resolveReadingFormat(currentSource.value?.format, book.value?.format))
);
const readsExternally = computed(() => opensPdfExternally.value && book.value?.format === 'pdf');
const externalOpenNote = computed(() => {
  if (!epubOriginal.value && !readsExternally.value) return '';
  if (readOnly.value || alwaysOpensCopy.value) return t('externalOpen.copyNote');
  return readsExternally.value ? t('externalOpen.pdfNote') : t('externalOpen.epubNote');
});

const { transferDestinationShelves, ensureShelvesLoaded } = useShelvesStore();
const hasTransferDestinations = computed(() => transferDestinationShelves.value.length > 0);

const readingPercent = computed(() => resolveReadingPercent(
  progress.value,
  progressContentLength.value ?? undefined
));
const readingAction = computed(() => getReadingAction(readingPercent.value));
const readingActionLabel = computed(() => {
  if (readingAction.value === 'continue') {
    return t('bookDetail.actions.continueReading', { percent: readingPercent.value });
  }
  return t(`bookDetail.actions.${readingAction.value === 'reread' ? 'reread' : 'startReading'}`);
});
const readingStatusLabel = computed(() => t(`bookDetail.progress.${readingAction.value}`));
const showManagementMenu = computed(
  () =>
    !readOnly.value ||
    canOpenBookFolder.value ||
    (outgoingCopyEnabled.value && hasTransferDestinations.value)
);
const restartingRead = ref(false);

async function onReadClick(): Promise<void> {
  if (restartingRead.value) {
    return;
  }

  if (readingAction.value !== 'reread' || readsExternally.value) {
    readBook();
    return;
  }

  restartingRead.value = true;
  actionError.value = '';
  try {
    await getBookshelfProvider().saveReadProgress(id.value, { char_offset: 0 });
    readBook();
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('bookDetail.errors.restartReading');
  } finally {
    restartingRead.value = false;
  }
}

const {
  state: offlineDownloadState,
  error: offlineDownloadError,
  checked: offlineDownloadChecked,
  supported: offlineDownloadSupported,
  refresh: refreshOfflineDownload,
  download: startOfflineDownload,
  remove: removeOfflineDownload
} = useOfflineDownload(() => id.value);

const showOfflineDownloadButton = offlineDownloadSupported;
const offlineCopyReadable = computed(
  () => offlineDownloadState.value === 'downloaded' || offlineDownloadState.value === 'update_available'
);
const offlineDownloadDisabled = computed(() => offlineDownloadState.value === 'downloading');
const offlineDownloadButtonLabel = computed(() => {
  switch (offlineDownloadState.value) {
    case 'downloading':
      return t('downloads.detail.downloading');
    case 'downloaded':
    case 'update_available':
      return t('downloads.detail.remove');
    case 'failed':
      return t('downloads.detail.retry');
    default:
      return t('downloads.detail.download');
  }
});

function onOfflineDownloadClick(): void {
  if (offlineCopyReadable.value) {
    void removeOfflineDownload();
    return;
  }
  void startOfflineDownload();
}

const downloadPromptRequested = computed(
  () =>
    route.query.downloadRequired === '1' &&
    !fileOnly.value &&
    offlineDownloadSupported.value &&
    offlineDownloadChecked.value
);
const downloadPromptOpen = ref(false);
watch(
  [downloadPromptRequested, offlineCopyReadable],
  ([requested, readable]) => {
    downloadPromptOpen.value = requested && (downloadPromptOpen.value || !readable);
  },
  { immediate: true }
);
const requestedSection = computed(() => {
  const section = Number(route.query.section ?? NaN);
  return Number.isInteger(section) ? section : undefined;
});

const refreshingStats = ref(false);
const metadataEditorOpen = ref(false);
const metadataEditorDirty = ref(false);
const { goBack: goBackFromDetail } = useSafeBackNavigation(() =>
  book.value ? booksRouteForFolderPath(getFolderPath(book.value)) : '/books'
);
const {
  showDiscardConfirmation: showMetadataLeaveConfirmation,
  cancelLeave: cancelMetadataLeave,
  confirmLeave: confirmMetadataLeave
} = useUnsavedChangesGuard(metadataEditorDirty, { goBack: goBackFromDetail });

function openMetadataEditor(): void {
  if (readOnly.value) {
    return;
  }
  metadataSaved.value = false;
  metadataEditorDirty.value = false;
  metadataEditorOpen.value = true;
}

function closeMetadataEditor(): void {
  metadataEditorOpen.value = false;
  metadataEditorDirty.value = false;
}

async function onMetadataSaved(updatedBook: Book): Promise<void> {
  const wasNSFW = book.value !== null && isBookNsfw(book.value);

  book.value = updatedBook;
  metadataEditorDirty.value = false;
  metadataSaved.value = true;

  if (!wasNSFW && isBookNsfw(updatedBook)) {
    await fetchDetail();
  }
}

async function onRefreshStats(): Promise<void> {
  const src = currentSource.value;
  if (!src) return;
  refreshingStats.value = true;
  actionError.value = '';
  try {
    await bookshelfWriter().refreshSourceMeta(id.value, src.id);
    await fetchDetail();
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('bookDetail.errors.updateStats');
  } finally {
    refreshingStats.value = false;
  }
}

useDocumentTitle(() => [t('bookDetail.documentTitle'), book.value?.title, 'PlainShelf']);

function goEditSources(): void {
  if (readOnly.value) {
    return;
  }
  void router.push(`/books/${id.value}/sources`);
}

function onCoverChanged(): void {
  void fetchDetail();
}

function onRequestMove(): void {
  if (readOnly.value || !book.value) {
    return;
  }
  requestMove(book.value);
}

function onRequestCopy(): void {
  if (readOnly.value || !book.value) {
    return;
  }
  requestCopy(book.value);
}

function onRequestTransfer(): void {
  if (!outgoingCopyEnabled.value || !book.value) {
    return;
  }
  requestTransfer(book.value);
}

function onTransferClose(): void {
  const movedAway =
    transferMode.value === 'move' && transferFinished.value && transferStatus.value !== 'failed';
  const from = transferTarget.value;
  cancelTransfer();
  if (movedAway && from) {
    void router.push(booksRouteForFolderPath(getFolderPath(from)));
  }
}

function onRequestDelete(): void {
  if (readOnly.value || !book.value) {
    return;
  }
  requestDelete(book.value);
}

watch(id, () => {
  closeMetadataEditor();
  cancelRemoveImportNote();
  metadataSaved.value = false;
  dismissActionError();
  void fetchDetail();
}, { immediate: true });

watch([id, offlineDownloadSupported], () => {
  void refreshOfflineDownload();
}, { immediate: true });

if (!readOnly.value) {
  void ensureShelvesLoaded();
}
</script>

<style scoped>
/* The parent `.page-area` (LayoutMain.vue) already reserves 16px top/bottom
   and 24px + safe-area left/right around routed pages. Negative margins here
   cancel that reserved space so the shell's background reaches every edge of
   the scroll area, while the padding below re-adds the same amount on top of
   the shell's own spacing so the visible content offset is unchanged. */
.detail-shell {
  background: var(--paper-gradient);
  min-height: calc(100vh - 60px + 16px + env(safe-area-inset-bottom, 0px));
  margin: -16px calc(-24px - env(safe-area-inset-right, 0px)) calc(-16px - env(safe-area-inset-bottom, 0px))
    calc(-24px - env(safe-area-inset-left, 0px));
  padding: 48px calc(52px + env(safe-area-inset-right, 0px)) calc(64px + env(safe-area-inset-bottom, 0px))
    calc(52px + env(safe-area-inset-left, 0px));
  font-family: 'Noto Sans TC Variable', 'Noto Sans SC Variable', 'Noto Sans TC', 'Avenir Next', sans-serif;
}

.detail-container {
  margin: 0 auto;
  max-width: 1050px;
  width: 100%;
}

.detail-panel {
  align-items: start;
  display: grid;
  gap: 0 7%;
  grid-template-areas:
    'cover summary'
    'cover reading'
    'details details';
  grid-template-columns: minmax(175px, 28%) minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  width: 100%;
}

.detail-cover-col {
  grid-area: cover;
  min-width: 0;
}

.detail-cover-col :deep(.detail-cover) {
  box-shadow:
    0 15px 28px -9px rgb(var(--shadow-rgb) / 0.25),
    0 2px 4px rgb(var(--shadow-rgb) / 0.15);
}

.detail-error {
  display: grid;
  gap: 10px;
}

.detail-error p {
  margin: 0;
}

.detail-error .button {
  justify-self: start;
}

.detail-notice {
  margin-bottom: 18px;
}

.import-note-error {
  color: var(--danger-ink);
  font-size: 13px;
  margin: 8px 0 0;
}

.detail-error,
.download-prompt,
.offline-download-error {
  scroll-margin-block: 76px calc(var(--mobile-tab-bar-height) + 16px + env(safe-area-inset-bottom, 0px));
}

.download-prompt {
  align-items: center;
  background: rgb(var(--surface-rgb) / 0.76);
  border: 1px solid var(--paper-border);
  border-left: 3px solid var(--paper-accent);
  border-radius: 12px;
  color: var(--paper-text);
  display: flex;
  flex-wrap: wrap;
  font-size: 14px;
  gap: 10px;
  padding: 12px 14px;
}

.download-prompt p {
  flex: 1 1 200px;
  margin: 0;
}

.download-prompt .button {
  min-height: 44px;
}

.reading-card {
  display: grid;
  gap: 20px;
}

.reading-status {
  background: rgb(var(--surface-rgb) / 0.8);
  border: 1px solid var(--paper-border);
  border-radius: 12px;
  display: grid;
  gap: 10px;
  max-width: 460px;
  padding: 16px 20px;
}

.progress-copy {
  align-items: end;
  display: flex;
  justify-content: space-between;
  gap: 16px;
}

.progress-eyebrow,
.progress-status {
  margin: 0;
}

.progress-eyebrow {
  color: var(--muted-soft);
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.progress-status {
  color: var(--text-body);
  font-size: 16px;
  font-weight: 720;
  margin-top: 2px;
}

.progress-device-note {
  color: var(--muted);
  font-size: 12px;
  margin: 0;
}

.progress-percent {
  color: var(--text-subtle);
  font-size: 18px;
}

.reading-card :deep(.progress-bar) {
  --surface-muted: var(--paper-border);
  height: 7px;
}

.primary-actions {
  align-items: stretch;
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  margin-top: 2px;
}

.primary-actions :deep(.button) {
  align-items: center;
  display: inline-flex;
  font-size: 14px;
  font-weight: 680;
  justify-content: center;
  min-height: 44px;
  padding: 10px 15px;
}

.read-button {
  min-width: 172px;
}

.more-trigger {
  gap: 8px;
}

.detail-actions-menu {
  min-width: 210px;
}

.detail-actions-menu .reka-menu-item {
  min-height: 44px;
}

.detail-menu-separator {
  border-top: 1px solid var(--border);
  margin: 5px 4px;
}

.detail-menu-danger {
  color: var(--danger);
}

.offline-download-error {
  color: var(--danger-ink);
  font-size: 13px;
  margin: 0;
}

@media (max-width: 768px) {
  .detail-shell {
    min-height: calc(100vh - 54px + 16px + env(safe-area-inset-bottom, 0px));
    padding: 22px calc(24px + env(safe-area-inset-right, 0px)) calc(60px + env(safe-area-inset-bottom, 0px))
      calc(24px + env(safe-area-inset-left, 0px));
  }

  .detail-panel {
    gap: 14px;
    grid-template-areas:
      'cover'
      'summary'
      'reading'
      'details';
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: none;
  }

  .detail-cover-col {
    justify-self: center;
    width: 135px;
  }

  .reading-card {
    gap: 12px;
  }

  .reading-status {
    gap: 6px;
    max-width: none;
    padding: 12px 16px;
  }

  .primary-actions {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .primary-actions :deep(.button) {
    width: 100%;
  }

  .read-button {
    grid-column: 1 / -1;
    min-width: 0;
  }
}

@media (max-width: 360px) {
  .primary-actions {
    grid-template-columns: 1fr;
  }

  .read-button {
    grid-column: auto;
  }
}
</style>
