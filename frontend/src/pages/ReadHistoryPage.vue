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
      trash
      :busy="deleting"
      :error="actionError"
      @cancel="cancelDelete"
      @confirm="confirmDelete"
    />
    <p v-if="actionError && !deleteTarget" class="error" role="alert">{{ actionError }}</p>
    <BookCollectionPage
      :title="t('readHistory.title')"
      :books="visibleBooks"
      :loading="loading"
      :error="error"
      :page="page"
      :page-size="pageSize"
      :total="books.length"
      :count="books.length"
      :empty-message="t('readHistory.empty')"
      empty-icon="recently-read"
      :page-size-options="PAGE_SIZE_OPTIONS"
      :can-open-book-folder="canOpenBookFolder"
      :read-only="readOnly"
      view-mode-storage-key="read-history"
      @retry="loadReadHistory"
      @activate="openDetail($event.id)"
      @edit="openMetadataEditor"
      @read="goRead"
      @open-book-folder="onOpenBookFolder"
      @download="onDownloadBook"
      @delete="onRequestDeleteBook"
      @update:page="onPageChange"
      @update:page-size="onPageSizeChange"
    >
      <template #toolbar>
        <button
          class="button clear-history-button"
          type="button"
          :disabled="books.length === 0 || loading || clearing"
          @click="onClearHistory"
        >
          {{ clearing ? t('readHistory.clearing') : t('readHistory.clear') }}
        </button>
      </template>
    </BookCollectionPage>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BookCollectionPage from '@/components/BookCollectionPage.vue';
import DeleteModal from '@/components/DeleteModal.vue';
import MetaEditorModal from '@/features/library/components/MetaEditorModal.vue';
import { getBookshelfProvider } from '@/providers';
import { useBookCollectionActions } from '@/composables/useBookCollectionActions';
import { useBookCollectionRoute } from '@/composables/useBookCollectionRoute';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useMetadataEditorModal } from '@/features/library/composables/useMetadataEditorModal';
import type { Book } from '@/types/book';
import { useI18n } from '@/i18n';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();

const books = ref<Book[]>([]);
const loading = ref(false);
const clearing = ref(false);
const error = ref('');
let listGeneration = 0;

useDocumentTitle(() => [t('readHistory.title'), t('app.name')]);

function buildPageQuery(nextPage: number): Record<string, string> {
  return {
    ...route.query,
    page: String(nextPage)
  } as Record<string, string>;
}

const { page, pageSize, visibleBooks, onPageChange, onPageSizeChange, PAGE_SIZE_OPTIONS } =
  useBookCollectionRoute({ items: books, buildQuery: buildPageQuery });

async function loadReadHistory(): Promise<void> {
  const generation = ++listGeneration;
  loading.value = true;
  error.value = '';

  try {
    const listed = await getBookshelfProvider().listReadHistoryBooks();
    if (generation === listGeneration) books.value = listed;
  } catch (err) {
    if (generation === listGeneration) {
      error.value = err instanceof Error ? err.message : t('readHistory.loadFailed');
    }
  } finally {
    if (generation === listGeneration) loading.value = false;
  }
}

async function refreshOnFocus(): Promise<void> {
  if (loading.value || clearing.value) return;

  const generation = ++listGeneration;
  try {
    const listed = await getBookshelfProvider().listReadHistoryBooks();
    if (generation !== listGeneration) return;
    books.value = listed;
    error.value = '';
  } catch {
    return;
  }
}

async function onClearHistory(): Promise<void> {
  if (books.value.length === 0 || clearing.value) {
    return;
  }

  listGeneration += 1;
  clearing.value = true;
  error.value = '';

  try {
    await getBookshelfProvider().clearReadHistory();
    books.value = [];
    if (page.value !== 1) {
      await router.replace({ path: route.path, query: buildPageQuery(1) });
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : t('readHistory.clearFailed');
  } finally {
    clearing.value = false;
  }
}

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
} = useBookCollectionActions({
  books,
  onDeleted: () => {
    void loadReadHistory();
  }
});

const {
  selectedBookId: selectedMetadataBookId,
  open: metadataEditorOpen,
  openEditor: openMetadataEditor,
  closeEditor: closeMetadataEditor,
  onSaved: onMetadataSaved
} = useMetadataEditorModal({ books, readOnly, refresh: loadReadHistory });

onMounted(() => {
  void loadReadHistory();
  window.addEventListener('focus', refreshOnFocus);
});

onBeforeUnmount(() => {
  window.removeEventListener('focus', refreshOnFocus);
});
</script>

<style scoped>
.clear-history-button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>
