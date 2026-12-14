<template>
  <div>
    <MetaEditorModal
      :open="metadataEditorOpen"
      :book-id="selectedMetadataBookId"
      @close="closeMetadataEditor"
      @saved="onMetadataSaved"
    />
    <DeleteModal
      :open="!!deleteTarget"
      :item-name="deleteTarget?.title || ''"
      :description="DELETE_BOOK_DESCRIPTION"
      :busy="deleting"
      :error="actionError"
      @cancel="cancelDelete"
      @confirm="confirmDelete"
    />
    <p v-if="actionError && !deleteTarget" class="error" role="alert">{{ actionError }}</p>
    <SeriesOrderEditor
      v-if="editingOrder"
      :title="seriesName"
      :books="seriesBooks"
      :busy="batchRunning"
      @cancel="editingOrder = false"
      @save="saveOrder"
    />
    <BookCollectionPage
      v-else
      :title="seriesName"
      :books="visibleBooks"
      :loading="loading || (!loaded && !error && !shelfUnreachable)"
      :shelf-initializing="shelfInitializing"
      :shelf-unreachable="shelfUnreachable"
      :error="error"
      :page="page"
      :page-size="pageSize"
      :total="seriesBooks.length"
      :count="seriesBooks.length"
      :empty-message="t('series.detailEmpty')"
      empty-icon="series"
      :page-size-options="PAGE_SIZE_OPTIONS"
      :can-open-book-folder="canOpenBookFolder"
      :read-only="readOnly"
      view-mode-storage-key="series"
      @retry="fetchBooks"
      @activate="openDetail($event.id)"
      @edit="openMetadataEditor"
      @read="goRead"
      @open-book-folder="onOpenBookFolder"
      @download="onDownloadBook"
      @delete="onRequestDeleteBook"
      @update:page="onPageChange"
      @update:page-size="onPageSizeChange"
    >
      <template #title-meta>
        <RouterLink to="/series">{{ t('series.backToAll') }}</RouterLink>
      </template>
      <template v-if="canEditOrder" #toolbar>
        <button
          type="button"
          class="button"
          data-testid="series-order-edit"
          :disabled="seriesTooLarge"
          :title="seriesTooLarge ? t('series.reorder.tooLarge', { max: MAX_BOOK_BATCH_SIZE }) : undefined"
          @click="editingOrder = true"
        >
          {{ t('series.reorder.edit') }}
        </button>
      </template>
    </BookCollectionPage>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import BookCollectionPage from '@/components/BookCollectionPage.vue';
import DeleteModal from '@/components/DeleteModal.vue';
import MetaEditorModal from '@/features/library/components/MetaEditorModal.vue';
import SeriesOrderEditor from '@/features/library/components/SeriesOrderEditor.vue';
import { booksInSeries } from '@/utils/series';
import { DELETE_BOOK_DESCRIPTION } from '@/composables/useBookActions';
import { useBookBatchOperations } from '@/composables/useBookBatchOperations';
import { useBookCollectionActions } from '@/composables/useBookCollectionActions';
import { useBookCollectionRoute } from '@/composables/useBookCollectionRoute';
import { useBookStore } from '@/composables/useBookStore';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useMetadataEditorModal } from '@/features/library/composables/useMetadataEditorModal';
import { useI18n } from '@/i18n';
import { MAX_BOOK_BATCH_SIZE } from '@/types/task';

const props = defineProps<{ name: string }>();

const route = useRoute();
const { t } = useI18n();
const { books, loaded, loading, error, shelfInitializing, shelfUnreachable, fetchBooks } = useBookStore();

const seriesName = computed(() => props.name.trim());
const seriesBooks = computed(() => booksInSeries(books.value, seriesName.value));

useDocumentTitle(() => [seriesName.value, t('series.title'), t('app.name')]);

const { page, pageSize, visibleBooks, onPageChange, onPageSizeChange, PAGE_SIZE_OPTIONS } =
  useBookCollectionRoute({
    items: seriesBooks,
    clampEnabled: loaded,
    buildQuery: (nextPage) => ({ ...route.query, page: String(nextPage) }) as Record<string, string>
  });

const {
  canOpenBookFolder,
  actionError,
  deleteTarget,
  deleting,
  readOnly,
  goRead,
  openDetail,
  cancelDelete,
  confirmDelete,
  onOpenBookFolder,
  onDownloadBook,
  onRequestDeleteBook
} = useBookCollectionActions({ books: seriesBooks, onDeleted: () => void fetchBooks() });

const {
  selectedBookId: selectedMetadataBookId,
  open: metadataEditorOpen,
  openEditor: openMetadataEditor,
  closeEditor: closeMetadataEditor,
  onSaved: onMetadataSaved
} = useMetadataEditorModal({ books, readOnly, refresh: fetchBooks });

const { running: batchRunning, startSetSeries } = useBookBatchOperations();
const editingOrder = ref(false);
const canEditOrder = computed(() => !readOnly.value && loaded.value && seriesBooks.value.length > 1);
const seriesTooLarge = computed(() => seriesBooks.value.length > MAX_BOOK_BATCH_SIZE);

watch([() => canEditOrder.value && !seriesTooLarge.value, seriesName], ([allowed], [, previousName]) => {
  if (!allowed || seriesName.value !== previousName) editingOrder.value = false;
});

async function saveOrder(orderedIds: string[], startIndex: number): Promise<void> {
  const titles = Object.fromEntries(seriesBooks.value.map((book) => [book.id, book.title]));
  editingOrder.value = false;
  await startSetSeries(orderedIds, { name: seriesName.value, startIndex }, titles);
}
</script>
