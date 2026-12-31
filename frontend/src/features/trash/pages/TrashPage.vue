<template>
  <section class="trash-page">
    <DeleteModal
      :open="pendingDeleteBook !== null"
      :title="t('trash.permanentDelete.title')"
      :item-name="pendingDeleteBook?.title ?? ''"
      :description="t('trash.permanentDelete.description')"
      :confirm-text="t('trash.permanentDelete.confirm')"
      :busy-text="t('trash.permanentDelete.busy')"
      :busy="Boolean(pendingDeleteBook && busyMap[pendingDeleteBook.id])"
      :error="actionError"
      @cancel="cancelPermanentDelete"
      @confirm="confirmPermanentDelete"
    />

    <ConfirmModal
      :open="emptyModalOpen"
      :title="t('trash.emptyAll.title')"
      :confirm-text="t('trash.emptyAll.confirm')"
      :cancel-text="emptyFinished ? t('trash.emptyAll.close') : t('common.cancel')"
      :busy-text="t('trash.emptyAll.busy')"
      :busy="emptying"
      :confirm-disabled="emptyFinished"
      variant="danger"
      @cancel="closeEmptyModal"
      @confirm="confirmEmptyTrash"
    >
      <template v-if="!emptyStarted">
        <p>{{ emptyQuestionText }}</p>
        <p>{{ t('trash.emptyAll.description') }}</p>
      </template>
      <template v-else>
        <p>{{ emptyStatusText }}</p>
        <ProgressBar
          :value="emptyPercentage"
          :label="t('trash.emptyAll.progressLabel')"
        />
        <p class="progress-value">{{ Math.round(emptyPercentage) }}%</p>
      </template>
      <p v-if="emptyError" class="error" role="alert">{{ emptyError }}</p>
    </ConfirmModal>

    <header class="trash-header">
      <h2 class="page-title">{{ t('trash.title') }}</h2>
      <div class="header-actions">
        <button
          v-if="!readOnly"
          type="button"
          class="button danger-quiet"
          :disabled="loading || emptying"
          @click="requestEmptyTrash"
        >
          {{ t('trash.emptyAll.action') }}
        </button>
        <button v-if="error" type="button" class="button" :disabled="loading" @click="loadTrash">
          {{ t('common.retry') }}
        </button>
      </div>
    </header>

    <p v-if="restoreNotice && !error" class="restore-notice" role="status">{{ restoreNotice }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="actionError && pendingDeleteBook === null" class="error" role="alert">{{ actionError }}</p>
    <p v-else-if="loading" class="loading">{{ t('trash.loading') }}</p>
    <EmptyState
      v-else-if="items.length === 0"
      icon="trash"
      :title="t('trash.empty')"
      :description="t('trash.emptyDescription')"
    />

    <template v-else>
      <table class="trash-table panel">
        <thead>
          <tr>
            <th>{{ t('trash.columns.title') }}</th>
            <th>{{ t('trash.columns.authors') }}</th>
            <th>{{ t('trash.columns.originalFolder') }}</th>
            <th>{{ t('trash.columns.originalPath') }}</th>
            <th>{{ t('trash.columns.deletedAt') }}</th>
            <th>{{ t('trash.columns.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="book in visibleItems" :key="book.id">
            <td class="trash-title">{{ book.title }}</td>
            <td :data-label="t('trash.columns.authors')">{{ formatAuthors(book.authors) }}</td>
            <td :data-label="t('trash.columns.originalFolder')">{{ formatFolder(book.original_folder) }}</td>
            <td :data-label="t('trash.columns.originalPath')">{{ book.original_path ?? '-' }}</td>
            <td :data-label="t('trash.columns.deletedAt')">{{ formatDeletedAt(book.deleted_at) }}</td>
            <td class="actions">
              <template v-if="!readOnly">
                <button
                  type="button"
                  class="button"
                  :disabled="Boolean(busyMap[book.id])"
                  @click="restore(book.id)"
                >
                  {{ t('trash.actions.restore') }}
                </button>
                <button
                  type="button"
                  class="button danger-quiet"
                  :disabled="Boolean(busyMap[book.id])"
                  @click="requestPermanentDelete(book)"
                >
                  {{ t('trash.actions.permanentDelete') }}
                </button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>

      <Pagination
        :page="page"
        :total="items.length"
        :page-size="pageSize"
        :page-size-options="PAGE_SIZE_OPTIONS"
        @update:page="onPageChange"
        @update:page-size="onPageSizeChange"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import ConfirmModal from '@/components/ConfirmModal.vue';
import DeleteModal from '@/components/DeleteModal.vue';
import EmptyState from '@/components/EmptyState.vue';
import Pagination from '@/components/Pagination.vue';
import ProgressBar from '@/components/ProgressBar.vue';
import { bookshelfWriter, getBookshelfProvider } from '@/providers';
import { useBookCollectionRoute } from '@/composables/useBookCollectionRoute';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useTaskChainProgress } from '@/composables/useTaskChainProgress';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useI18n } from '@/i18n';
import type { Book, TrashedBook } from '@/types/book';
import { getFolderPath } from '@/utils/folders';

const route = useRoute();
const { t } = useI18n();
const { writesEnabled } = useWriteAccess();
const readOnly = computed(() => !writesEnabled.value);
const { books, fetchBooks } = useBookStore();
const { fetchFolders } = useFolderStore();
const items = ref<TrashedBook[]>([]);
const listingComplete = ref(true);
const loading = ref(false);
const loaded = ref(false);
const error = ref('');
const actionError = ref('');
const restoreNotice = ref('');
const pendingDeleteBook = ref<TrashedBook | null>(null);
const busyMap = ref<Record<string, boolean>>({});

function buildPageQuery(nextPage: number): Record<string, string> {
  return {
    ...route.query,
    page: String(nextPage)
  } as Record<string, string>;
}

const {
  page,
  pageSize,
  visibleBooks: visibleItems,
  onPageChange,
  onPageSizeChange,
  PAGE_SIZE_OPTIONS
} = useBookCollectionRoute<TrashedBook>({
  items,
  buildQuery: buildPageQuery,
  clampEnabled: loaded
});

const emptyModalOpen = ref(false);

const {
  status: emptyStatus,
  percentage: emptyPercentage,
  error: emptyError,
  started: emptyStarted,
  running: emptying,
  finished: emptyFinished,
  start: startEmptyTrash,
  reset: resetEmptyProgress
} = useTaskChainProgress({
  onSettled: () => loadTrash(),
  startFailedMessage: () => t('trash.emptyAll.startFailed'),
  pollFailedMessage: () => t('trash.emptyAll.pollFailed')
});

const emptyQuestionText = computed(() =>
  listingComplete.value && items.value.length > 0
    ? t('trash.emptyAll.question', { count: items.value.length })
    : t('trash.emptyAll.questionUnknownCount')
);

const emptyStatusText = computed(() => {
  switch (emptyStatus.value) {
    case 'completed':
      return t('trash.emptyAll.completed');
    case 'partially_completed':
      return t('trash.emptyAll.partiallyCompleted');
    case 'failed':
      return t('trash.emptyAll.failed');
    case 'running':
      return t('trash.emptyAll.running');
    default:
      return t('trash.emptyAll.pending');
  }
});

useDocumentTitle(() => [t('trash.title'), 'PlainShelf']);

function formatAuthors(authors: string[] | undefined): string {
  if (!authors || authors.length === 0) {
    return '-';
  }
  return authors.join(', ');
}

function formatFolder(folder: string[] | undefined): string {
  if (!folder || folder.length === 0) {
    return '/';
  }
  return folder.join('/');
}

function formatDeletedAt(value: string | undefined): string {
  if (!value) {
    return '-';
  }

  const time = new Date(value);
  if (Number.isNaN(time.getTime())) {
    return value;
  }
  return time.toLocaleString();
}

async function loadTrash(): Promise<void> {
  loading.value = true;
  error.value = '';
  actionError.value = '';
  try {
    const listing = await getBookshelfProvider().listTrashedBooks();
    items.value = listing.books;
    listingComplete.value = listing.complete;
    loaded.value = true;
  } catch (err) {
    error.value = err instanceof Error ? err.message : t('trash.loadFailed');
  } finally {
    loading.value = false;
  }
}

async function restore(id: string): Promise<void> {
  if (readOnly.value || busyMap.value[id]) {
    return;
  }

  actionError.value = '';
  restoreNotice.value = '';
  const book = items.value.find((item) => item.id === id);
  busyMap.value = { ...busyMap.value, [id]: true };
  try {
    await bookshelfWriter().restoreTrashedBook(id);
    await Promise.all([loadTrash(), fetchBooks(), fetchFolders()]);
    restoreNotice.value = restoredNotice(book?.title ?? id, books.value.find((item) => item.id === id));
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('trash.restoreFailed');
  } finally {
    const { [id]: _ignored, ...rest } = busyMap.value;
    busyMap.value = rest;
  }
}

function restoredNotice(title: string, restored: Book | undefined): string {
  if (!restored) return t('trash.restoredElsewhere', { title });
  const folder = getFolderPath(restored);
  return folder ? t('trash.restored', { title, folder }) : t('trash.restoredToTop', { title });
}

function requestPermanentDelete(book: TrashedBook): void {
  if (readOnly.value) {
    return;
  }

  actionError.value = '';
  pendingDeleteBook.value = book;
}

function cancelPermanentDelete(): void {
  if (pendingDeleteBook.value && busyMap.value[pendingDeleteBook.value.id]) {
    return;
  }
  pendingDeleteBook.value = null;
  actionError.value = '';
}

async function confirmPermanentDelete(): Promise<void> {
  const book = pendingDeleteBook.value;
  if (readOnly.value || !book || busyMap.value[book.id]) {
    return;
  }

  busyMap.value = { ...busyMap.value, [book.id]: true };
  actionError.value = '';
  try {
    await bookshelfWriter().deleteTrashedBook(book.id);
    pendingDeleteBook.value = null;
    await loadTrash();
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('trash.permanentDeleteFailed');
  } finally {
    const { [book.id]: _ignored, ...rest } = busyMap.value;
    busyMap.value = rest;
  }
}

function requestEmptyTrash(): void {
  if (readOnly.value) {
    return;
  }

  actionError.value = '';
  resetEmptyProgress();
  emptyModalOpen.value = true;
}

function closeEmptyModal(): void {
  if (emptying.value) {
    return;
  }

  resetEmptyProgress();
  emptyModalOpen.value = false;
}

async function confirmEmptyTrash(): Promise<void> {
  if (readOnly.value || emptyStarted.value) {
    return;
  }

  await startEmptyTrash(() => bookshelfWriter().emptyTrash());
}

onMounted(() => {
  void loadTrash();
});
</script>

<style scoped>
.trash-page {
  padding-bottom: 24px;
}

.trash-header {
  align-items: center;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.trash-table {
  border-collapse: separate;
  border-spacing: 0;
  font-size: 14px;
  margin-top: 16px;
  width: 100%;
}

.trash-table th,
.trash-table td {
  padding: 12px 16px;
  text-align: left;
  vertical-align: middle;
}

.trash-table th {
  background: var(--surface-subtle);
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.trash-table th:first-child {
  border-top-left-radius: 11px;
}

.trash-table th:last-child {
  border-top-right-radius: 11px;
}

.trash-table td {
  border-top: 1px solid var(--border);
}

.trash-title {
  font-weight: 600;
}

.restore-notice {
  color: var(--muted);
}

.header-actions {
  display: flex;
  gap: 8px;
}

.actions {
  white-space: nowrap;
}

.actions .button + .button {
  margin-left: 8px;
}

.progress-value {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
  text-align: right;
}

.actions .button {
  font-size: 13px;
  padding: 6px 10px;
}

@media (max-width: 760px) {
  .trash-page {
    padding-bottom: 16px;
  }

  .trash-table,
  .trash-table tbody,
  .trash-table tr {
    display: block;
  }

  .trash-table thead {
    display: none;
  }

  .trash-table tr {
    padding: 12px 16px;
  }

  .trash-table tr + tr {
    border-top: 1px solid var(--border);
  }

  .trash-table td {
    border: 0;
    display: flex;
    gap: 8px;
    overflow-wrap: anywhere;
    padding: 2px 0;
  }

  .trash-table td[data-label] {
    font-size: 13px;
  }

  .trash-table td[data-label]::before {
    color: var(--muted);
    content: attr(data-label);
    flex: 0 0 96px;
  }

  .trash-table .actions {
    justify-content: flex-end;
    padding-top: 8px;
  }
}
</style>
