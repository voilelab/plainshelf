<template>
  <div class="library-page">
    <MetaEditorModal
      :open="metadataEditorOpen"
      :book-id="selectedMetadataBookId"
      @close="closeMetadataEditor"
      @saved="onMetadataSaved"
    />
    <MoveBooksModal
      :open="moveBooksModalOpen"
      :count="selection.count.value"
      :options="folderOptions"
      :busy="batchOperations.running.value"
      @cancel="moveBooksModalOpen = false"
      @submit="submitBatchMove"
    />
    <SetSeriesModal
      :open="setSeriesModalOpen"
      :count="selection.count.value"
      :known-names="knownSeriesNames"
      :busy="batchOperations.running.value"
      @cancel="setSeriesModalOpen = false"
      @submit="submitBatchSetSeries"
    />
    <ConfirmModal
      :open="trashBooksModalOpen"
      :title="t('bookCollection.selection.trashTitle')"
      :confirm-text="t('bookCollection.selection.confirmTrash')"
      :busy-text="t('bookCollection.selection.processing')"
      :busy="batchOperations.running.value"
      variant="danger"
      @cancel="trashBooksModalOpen = false"
      @confirm="submitBatchTrash"
    >
      <p>{{ t('bookCollection.selection.trashQuestion', { count: selection.count.value }) }}</p>
      <p>{{ t('bookCollection.selection.trashDescription') }}</p>
    </ConfirmModal>
    <BaseDialog
      :open="downloadBatchOpen"
      :title="t('bookCollection.selection.download')"
      :dismissible="!downloadBatchRunning"
      :busy="downloadBatchRunning"
      @close="closeDownloadBatch"
    >
      <DialogFrame
        :title="t('bookCollection.selection.download')"
        :close-disabled="downloadBatchRunning"
        @close="closeDownloadBatch"
      >
        <p>{{ downloadBatchStatusText }}</p>
        <ProgressBar :value="downloadBatchPercentage" :label="t('bookCollection.selection.progressLabel')" />
        <p class="progress-value">{{ Math.round(downloadBatchPercentage) }}%</p>
        <ul v-if="downloadBatchFailures.length" class="batch-failures">
          <li v-for="failure in downloadBatchFailures" :key="failure.id">
            <strong>{{ failure.title }}</strong> — {{ failure.message }}
          </li>
        </ul>
        <template #footer>
          <button type="button" class="button" :disabled="downloadBatchRunning" @click="closeDownloadBatch">
            {{ t('bookCollection.selection.close') }}
          </button>
        </template>
      </DialogFrame>
    </BaseDialog>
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
    <p v-if="shelfRefresh.error.value" class="error" role="alert">{{ shelfRefresh.error.value }}</p>
    <p v-if="charCountError" class="error" role="alert">{{ charCountError }}</p>
    <OfflineNotice :reload-books="reloadBooks" />
    <BookCollectionPage
      :title="selectedFolderTitle"
      :books="visibleBooks"
      :loading="collectionLoading"
      :shelf-initializing="shelfInitializing"
      :shelf-unreachable="shelfUnreachable"
      :error="error"
      :page="page"
      :page-size="pageSize"
      :total="total"
      :count="total"
      :empty-message="emptyMessage"
      :empty-description="filtersHideEveryBook ? t('library.empty.clearFiltersHint') : undefined"
      :page-size-options="PAGE_SIZE_OPTIONS"
      :can-open-book-folder="canOpenBookFolder"
      :read-only="readOnly"
      :selection-enabled="selectionEnabled"
      :mobile-selection="isMobileEnv"
      :selection-busy="batchOperations.running.value || downloadBatchRunning"
      :selected-ids="selection.selectedIds.value"
      @retry="reloadBooks"
      @activate="onBookActivate"
      @toggle-selection="onToggleSelection"
      @long-press="onLongPress"
      @clear-selection="selection.clear"
      @select-all="selectVisibleBooks"
      @batch-move="openBatchMove"
      @batch-delete="openBatchTrash"
      @batch-set-series="openBatchSetSeries"
      @batch-download="startBatchDownload"
      @edit="openMetadataEditor"
      @read="goRead"
      @open-book-folder="onOpenBookFolder"
      @download="onDownloadBook"
      @delete="onRequestDeleteBook"
      @update:page="onPageChange"
      @update:page-size="onPageSizeChange"
      @view-mode-change="viewMode = $event"
    >
      <template #title-meta>
        <template v-if="isRootFolderSelected">
          <button type="button" class="breadcrumb-link" @click="onSelectAllBooks">{{ t('library.allBooks') }}</button>
        </template>
        <template v-else-if="selectedFolderSegments.length > 0">
          <button type="button" class="breadcrumb-link" @click="onSelectAllBooks">{{ t('library.allBooks') }}</button>
          <span class="breadcrumb-separator" aria-hidden="true">/</span>
          <template v-for="(segment, index) in selectedFolderSegments" :key="`${segment}-${index}`">
            <button
              type="button"
              class="breadcrumb-link"
              @click="onSelectBreadcrumb(index)"
            >
              {{ segment }}
            </button>
            <span
              v-if="index < selectedFolderSegments.length - 1"
              class="breadcrumb-separator"
              aria-hidden="true"
            >
              /
            </span>
          </template>
        </template>
        <span v-else class="all-books-meta">{{ t('library.allBooks') }}</span>
      </template>

      <template #toolbar>
        <div class="toolbar-bar sort-bar">
          <label class="toolbar-label sort-label" for="books-sort">{{ t('library.sort') }}</label>
          <SelectRoot :model-value="sortBy" @update:model-value="onSortSelectChange">
            <SelectTrigger id="books-sort" class="toolbar-control toolbar-select sort-select">
              <SelectValue>{{ sortLabel }}</SelectValue>
            </SelectTrigger>
            <SelectPortal>
              <SelectContent class="reka-menu" position="popper" align="start" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
                <SelectViewport>
                  <SelectItem class="reka-menu-item" value="updated_at">
                    <SelectItemText>{{ t('library.sortBy.updated') }}</SelectItemText>
                  </SelectItem>
                  <SelectItem class="reka-menu-item" value="created_at">
                    <SelectItemText>{{ t('library.sortBy.created') }}</SelectItemText>
                  </SelectItem>
                  <SelectItem class="reka-menu-item" value="title">
                    <SelectItemText>{{ t('library.sortBy.title') }}</SelectItemText>
                  </SelectItem>
                </SelectViewport>
              </SelectContent>
            </SelectPortal>
          </SelectRoot>
          <button
            type="button"
            class="button toolbar-control toolbar-button sort-order-btn"
            :aria-label="sortOrderLabel"
            :title="sortOrderLabel"
            @click="toggleOrder"
          >
            <Icon :name="sortOrder === 'asc' ? 'sort-ascending' : 'sort-descending'" class="sort-order-icon" />
          </button>
        </div>
        <FilterPanel
          :books="books"
          :read-only="readOnly"
          :char-count-supported="charCountFilterSupported"
          :char-count-unknown-count="unknownCharCountCount"
          :char-count-refresh-running="contentStatsRunning"
          :char-count-refresh-label="contentStatsLabel"
          :char-count-refresh-outcome="contentStatsOutcome"
          :char-count-refresh-error="contentStatsError"
          @refresh-stats="startContentStatsRefresh"
        />
        <div class="toolbar-bar search-bar">
          <span class="search-field">
            <input
              ref="searchInput"
              v-model="searchInputValue"
              class="toolbar-control toolbar-input search-input"
              type="search"
              :placeholder="t('library.searchPlaceholder')"
              @keydown.enter="onSearchEnter"
              @compositionstart="onCompositionStart"
              @compositionend="onCompositionEnd"
            />
            <button
              v-if="searchInputValue"
              type="button"
              class="toolbar-button toolbar-small search-clear-btn"
              :aria-label="t('library.clearSearch')"
              @click="clearSearch"
            >✕</button>
          </span>
        </div>
        <div class="toolbar-actions-group">
          <DropdownMenuRoot v-if="libraryMenuVisible">
            <DropdownMenuTrigger class="button library-more-trigger" :aria-label="t('library.moreActions')">⋯</DropdownMenuTrigger>
            <DropdownMenuPortal>
              <DropdownMenuContent class="reka-menu library-more-menu" align="end" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
                <template v-if="shelfRefresh.supported.value">
                  <DropdownMenuItem
                    class="reka-menu-item shelf-refresh-item"
                    :disabled="shelfRefresh.refreshing.value"
                    @select="onShelfRefreshSelect"
                  >
                    {{ shelfRefresh.refreshing.value ? t('library.refreshingShelf') : t('library.refreshShelf') }}
                  </DropdownMenuItem>
                  <p v-if="lastSyncedLabel" class="shelf-refresh-status">{{ lastSyncedLabel }}</p>
                </template>
                <DropdownMenuItem v-if="setsShelfBackdrop" class="reka-menu-item" @select="backdropModalOpen = true">
                  {{ t('library.backdrop.button') }}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenuPortal>
          </DropdownMenuRoot>
          <DropdownMenuRoot v-if="!readOnly">
            <DropdownMenuTrigger class="button">{{ t('library.import') }}</DropdownMenuTrigger>
            <DropdownMenuPortal>
              <DropdownMenuContent class="reka-menu" align="end" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
                <DropdownMenuItem class="reka-menu-item" @select="openImportFromFiles">{{ t('library.importFromFiles') }}</DropdownMenuItem>
                <DropdownMenuItem class="reka-menu-item" @select="openNewEmptyBookModal">{{ t('library.newEmptyBook') }}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenuPortal>
          </DropdownMenuRoot>
        </div>
      </template>

      <template v-if="spineTiers.length > 0" #spine-overview>
        <SpineTiers
          :tiers="spineTiers"
          :all-collapsed="allTiersCollapsed"
          :can-open-book-folder="canOpenBookFolder"
          :read-only="readOnly"
          :selectable="selectionEnabled"
          :mobile-selection="isMobileEnv"
          :selected-ids="selection.selectedIds.value"
          @toggle="toggleTier"
          @toggle-all="toggleAllTiers"
          @open-folder="onSelectFolder"
          @activate="onBookActivate"
          @toggle-selection="onToggleSelection"
          @long-press="onLongPress"
          @batch-move="openBatchMove"
          @batch-delete="openBatchTrash"
          @edit="openMetadataEditor"
          @read="goRead"
          @open-book-folder="onOpenBookFolder"
          @download="onDownloadBook"
          @delete="onRequestDeleteBook"
        />
      </template>

      <template #filters>
        <ActiveFilterChips />
      </template>

      <template v-if="filtersHideEveryBook" #empty-actions>
        <button type="button" class="button" @click="clearSearchAndFilters">
          {{ t('library.empty.clearFilters') }}
        </button>
      </template>
    </BookCollectionPage>

    <ImportBookModal
      :open="importModalOpen"
      :current-folder-path="selectedFolder"
      :dropped-files="droppedFiles"
      :local-paths="desktopImportPaths"
      @close="closeImportModal"
      @read="readImported"
      @imported="onImported"
    />
    <ShelfBackdropModal :open="backdropModalOpen" @close="backdropModalOpen = false" />
    <NewEmptyBookModal
      :open="isNewEmptyBookModalOpen"
      :current-folder-path="selectedFolder"
      @close="closeNewEmptyBookModal"
      @imported="onImported"
    />
  </div>
</template>

<script setup lang="ts">
import { sortFolderPaths } from '@/utils/folders';
import { useShelfCapabilities } from '@/composables/useShelfCapabilities';
import { computed, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute } from 'vue-router';
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport
} from 'reka-ui';
import type { Book } from '@/types/book';
import BookCollectionPage from '@/components/BookCollectionPage.vue';
import Icon from '@/components/Icon.vue';
import DeleteModal from '@/components/DeleteModal.vue';
import ConfirmModal from '@/components/ConfirmModal.vue';
import BaseDialog from '@/components/BaseDialog.vue';
import DialogFrame from '@/components/DialogFrame.vue';
import ProgressBar from '@/components/ProgressBar.vue';
import ImportBookModal from '@/features/library/components/ImportBookModal.vue';
import MetaEditorModal from '@/components/metadataEditor/MetaEditorModal.vue';
import NewEmptyBookModal from '@/features/library/components/NewEmptyBookModal.vue';
import ShelfBackdropModal from '@/features/library/components/ShelfBackdropModal.vue';
import MoveBooksModal from '@/features/library/components/MoveBooksModal.vue';
import SetSeriesModal from '@/features/library/components/SetSeriesModal.vue';
import { summarizeSeries } from '@/utils/series';
import OfflineNotice from '@/features/library/components/OfflineNotice.vue';
import SpineTiers from '@/features/library/components/SpineTiers.vue';
import FilterPanel from '@/features/library/components/FilterPanel.vue';
import ActiveFilterChips from '@/features/library/components/ActiveFilterChips.vue';
import { useBookFilters } from '@/features/library/composables/useBookFilters';
import { useBookCollectionActions } from '@/composables/useBookCollectionActions';
import { countPages, pageSlice } from '@/composables/useBookCollectionRoute';
import { useBookStore } from '@/composables/useBookStore';
import { useCharCountIndex } from '@/composables/useCharCountIndex';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useBookPagination } from '@/composables/useBookPagination';
import { useFolderStore } from '@/composables/useFolderStore';
import { useShelfRefresh } from '@/features/library/composables/useShelfRefresh';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useBooksRouteQuery } from '@/features/library/composables/useBooksRouteQuery';
import { useBooksSearch } from '@/features/library/composables/useBooksSearch';
import { useSearchShortcut } from '@/features/library/composables/useSearchShortcut';
import { useBooksSort } from '@/features/library/composables/useBooksSort';
import { useContentStatsRefresh } from '@/features/library/composables/useContentStatsRefresh';
import { useLibraryImport } from '@/features/library/composables/useLibraryImport';
import { useLibraryNavigation } from '@/features/library/composables/useLibraryNavigation';
import { useLibrarySelection } from '@/features/library/composables/useLibrarySelection';
import { useSpineTiers } from '@/features/library/composables/useSpineTiers';
import { useMetadataEditorModal } from '@/composables/useMetadataEditorModal';
import {
  BOOK_FILTERS,
  PANEL_BOOK_FILTERS,
  charCountFilter,
  foldersFilter,
  searchFilter
} from '@/composables/bookFilters/registry';
import {
  applyBookFilters,
  soleBlockingFilter,
  type ActiveBookFilter
} from '@/composables/bookFilters/apply';
import { filterValueLabel } from '@/features/library/utils/filterLabels';
import { isCharCountRangeActive } from '@/utils/charCountFilter';
import { getStoredBooksViewMode } from '@/utils/booksViewMode';
import { useI18n } from '@/i18n';
import { isMobileRuntime } from '@/platform/runtime';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import '@/styles/toolbar-controls.css';
import { SAFE_AREA_PADDING, SELECT_SAFE_AREA_PADDING } from '@/utils/safeArea';

const { t } = useI18n();
const route = useRoute();

const { books, loading, error, shelfInitializing, shelfUnreachable, downloadedOnly, fetchBooks } = useBookStore();
const { folders, folderMeta: folderMetadata } = useFolderStore();
const { selectedShelfID } = useShelvesStore();
const { pageSize, setPageSize, PAGE_SIZE_OPTIONS } = useBookPagination();
const {
  selectedFolder,
  page,
  sortBy,
  sortOrder,
  searchQuery,
  charCountRange,
  isImportModalOpen,
  pushBooksQuery,
  replaceBooksQuery,
  isBooksQueryNormalized,
  openImportModalQuery,
  closeImportModalQuery
} = useBooksRouteQuery();
const {
  searchInputValue,
  cancelPendingCommit,
  onCompositionStart,
  onCompositionEnd,
  onSearchEnter,
  clearSearch
} = useBooksSearch(searchQuery, (search) => {
  void replaceBooksQuery({ folder: selectedFolder.value, page: 1, search });
});
const searchInput = ref<HTMLInputElement | null>(null);
useSearchShortcut(searchInput);
onBeforeRouteLeave(cancelPendingCommit);
const { hasActive: hasActivePanelFilters, clearAll: clearPanelFilters } = useBookFilters();
const booksLoaded = ref<boolean>(false);
const isMobileEnv = computed(() => isMobileRuntime());
const { setsShelfBackdrop } = getPlatformCapabilities();
const backdropModalOpen = ref(false);
const folderOptions = computed(() => sortFolderPaths([...new Set(folders.value.filter((folder) => folder && folder !== '/'))].sort(), folderMetadata.value));
const visibleBookIds = computed(() => visibleBooks.value.map((book) => book.id));

const charCountIndex = useCharCountIndex();

const charCountFilterSupported = computed(
  () => useShelfCapabilities().charCount.value
);

async function reloadBooks(): Promise<void> {
  booksLoaded.value = false;
  await fetchBooks();
  booksLoaded.value = true;
  await loadCharCountsIfNeeded();
}

async function loadCharCountsIfNeeded(): Promise<void> {
  if (!charCountFilterSupported.value || !isCharCountRangeActive(charCountRange.value)) {
    return;
  }
  await charCountIndex.load();
}

async function reloadBooksAfterImport(): Promise<void> {
  charCountIndex.invalidate();
  await reloadBooks();
}

const shelfRefresh = useShelfRefresh();

const lastSyncedLabel = computed(() => {
  if (!shelfRefresh.tracksLastSynced.value) {
    return '';
  }
  return shelfRefresh.lastSyncedAt.value === null
    ? t('library.neverSynced')
    : t('library.lastSynced', { time: new Date(shelfRefresh.lastSyncedAt.value).toLocaleString() });
});

const sortOrderLabel = computed(() => (sortOrder.value === 'asc' ? t('library.order.asc') : t('library.order.desc')));

const libraryMenuVisible = computed(() => shelfRefresh.supported.value || setsShelfBackdrop);

function onShelfRefreshSelect(event: Event): void {
  event.preventDefault();
  void shelfRefresh.refresh();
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
    void reloadBooks();
  }
});

const {
  selectedBookId: selectedMetadataBookId,
  open: metadataEditorOpen,
  openEditor: openMetadataEditor,
  closeEditor: closeMetadataEditor,
  onSaved: onMetadataSaved
} = useMetadataEditorModal({ books, readOnly, refresh: reloadBooks });

const importModalOpen = computed(() => isImportModalOpen.value && !readOnly.value);

const {
  selection,
  batchOperations,
  selectionEnabled,
  moveBooksModalOpen,
  trashBooksModalOpen,
  setSeriesModalOpen,
  downloadBatchOpen,
  downloadBatchRunning,
  downloadBatchPercentage,
  downloadBatchFailures,
  downloadBatchStatusText,
  onBookActivate,
  onToggleSelection,
  onLongPress,
  selectVisibleBooks,
  openBatchMove,
  openBatchTrash,
  openBatchSetSeries,
  submitBatchMove,
  submitBatchTrash,
  submitBatchSetSeries,
  startBatchDownload,
  closeDownloadBatch
} = useLibrarySelection({ books, visibleBookIds, isMobileEnv, readOnly, openDetail, reloadBooks });
const knownSeriesNames = computed(() => summarizeSeries(books.value).map((series) => series.name));

const {
  isNewEmptyBookModalOpen,
  droppedFiles,
  desktopImportPaths,
  openImportFromFiles,
  openNewEmptyBookModal,
  closeNewEmptyBookModal,
  closeImportModal,
  onImported
} = useLibraryImport({
  readOnly,
  isImportModalOpen,
  openImportModalQuery,
  closeImportModalQuery,
  reloadAfterImport: reloadBooksAfterImport
});

async function readImported(id: string): Promise<void> {
  await closeImportModal();
  goRead(id);
}

const {
  isRootFolderSelected,
  selectedFolderTitle,
  selectedFolderSegments,
  onSelectAllBooks,
  onSelectFolder,
  onSelectBreadcrumb,
  onPageChange,
  onPageSizeChange,
  sortLabel,
  onSortSelectChange,
  toggleOrder
} = useLibraryNavigation({ selectedFolder, page, sortBy, sortOrder, pushBooksQuery }, setPageSize);


const pageTitleSegments = computed(() => {
  const query = searchQuery.value.trim();
  if (query) {
    return [t('library.titleSearch'), query, t('app.name')] as const;
  }

  if (selectedFolder.value) {
    return [t('library.titleFolder'), selectedFolderTitle.value, t('app.name')] as const;
  }

  return [t('app.name')] as const;
});

useDocumentTitle(pageTitleSegments);

const charCountFilterActive = computed(
  () => charCountFilterSupported.value && isCharCountRangeActive(charCountRange.value)
);

function augmentBook(book: Book): Book {
  return book.char_count !== undefined
    ? book
    : { ...book, char_count: charCountIndex.counts.value.get(book.id) };
}

function charCountOf(book: Book): number | undefined {
  return book.char_count ?? charCountIndex.counts.value.get(book.id);
}

const activeFilters = computed<ActiveBookFilter[]>(() => {
  const result: ActiveBookFilter[] = [];
  for (const filter of BOOK_FILTERS) {
    if (filter.supported?.() === false) {
      continue;
    }
    const value = filter.parse(route.query);
    if (!filter.isActive(value)) {
      continue;
    }
    if (filter.key === charCountFilter.key && !charCountIndex.ready.value) {
      continue;
    }
    result.push({ filter, value });
  }
  return result;
});

const activePanelFilterSelectionKey = computed(() =>
  PANEL_BOOK_FILTERS.map((filter) => {
    const value = filter.parse(route.query);
    return filter.isActive(value) ? `${filter.key}=${JSON.stringify(filter.serialize(value))}` : '';
  })
    .filter(Boolean)
    .join('&')
);

const filteredBooks = computed(() => applyBookFilters(books.value, activeFilters.value, augmentBook));
const { sortedBooks } = useBooksSort(filteredBooks, sortBy, sortOrder);

const unknownCharCountCount = computed(() => {
  if (!charCountFilterActive.value || !charCountIndex.ready.value) {
    return 0;
  }
  return filteredBooks.value.filter((book) => charCountOf(book) === undefined).length;
});

const {
  running: contentStatsRunning,
  label: contentStatsLabel,
  outcome: contentStatsOutcome,
  error: contentStatsError,
  start: startContentStats
} = useContentStatsRefresh(unknownCharCountCount, () => {
  void charCountIndex.refresh();
});

function startContentStatsRefresh(): void {
  if (readOnly.value) {
    return;
  }
  void startContentStats();
}

const collectionLoading = computed(() => loading.value);

const charCountError = computed(() =>
  charCountFilterActive.value ? charCountIndex.error.value : ''
);

const total = computed(() => filteredBooks.value.length);
const totalPages = computed(() => countPages(total.value, pageSize.value));

const viewMode = ref(getStoredBooksViewMode());
const {
  tiers: spineTiers,
  shownBooks: tierBooks,
  allCollapsed: allTiersCollapsed,
  toggleTier,
  toggleAllTiers
} = useSpineTiers({
  active: computed(() => viewMode.value === 'spine' && !selectedFolder.value),
  books: sortedBooks,
  folderMetadata,
  shelfId: selectedShelfID
});

const visibleBooks = computed(() =>
  spineTiers.value.length > 0 ? tierBooks.value : pageSlice(sortedBooks.value, page.value, pageSize.value)
);

const blamedFilter = computed(() => {
  if (collectionLoading.value || books.value.length === 0 || filteredBooks.value.length > 0) {
    return null;
  }
  return soleBlockingFilter(books.value, activeFilters.value, augmentBook);
});

const filtersHideEveryBook = computed(
  () =>
    !collectionLoading.value &&
    books.value.length > 0 &&
    filteredBooks.value.length === 0 &&
    (searchQuery.value !== '' || hasActivePanelFilters.value)
);

async function clearSearchAndFilters(): Promise<void> {
  await clearPanelFilters();
  clearSearch();
}

const emptyMessage = computed(() => {
  if (books.value.length === 0) {
    return downloadedOnly.value ? t('library.empty.noDownloadedBooks') : t('library.empty.noBooksYet');
  }
  const blamed = blamedFilter.value;
  if (blamed) {
    switch (blamed.filter.key) {
      case searchFilter.key: {
        const folderSuffix = selectedFolder.value
          ? t('common.inFolder', { folder: selectedFolderTitle.value })
          : '';
        return t('library.empty.noBooksFound', { query: String(blamed.value), folderSuffix });
      }
      case foldersFilter.key:
        return t('library.empty.noBooksInFolder', { folder: selectedFolderTitle.value });
      case charCountFilter.key:
        return t('library.empty.noBooksInCharCountRange');
      default:
        return t('library.empty.noBooksForCondition', {
          condition: filterValueLabel(blamed.filter, blamed.value, t)
        });
    }
  }
  if (activeFilters.value.length > 0 && filteredBooks.value.length === 0 && !collectionLoading.value) {
    return t('library.empty.noBooksMatchFilters');
  }
  return t('library.empty.noBooksYet');
});

onMounted(() => {
  void reloadBooks().then(() => shelfRefresh.loadLastSyncedAt());
});


watch(selectedFolder, async () => {
  await reloadBooks();
});

watch(
  [selectedFolder, page, pageSize, sortBy, sortOrder, searchQuery, activePanelFilterSelectionKey, selectedShelfID],
  () => selection.clear()
);

watch(charCountFilterActive, (active) => {
  if (active) {
    void charCountIndex.load();
  }
});

watch(
  [selectedFolder, page, totalPages, booksLoaded],
  ([folder, currentPage, maxPage, hasLoaded]) => {
    const normalizedPage = hasLoaded ? Math.min(currentPage, maxPage) : currentPage;

    if (isBooksQueryNormalized({
      folder,
      page: normalizedPage,
      search: searchQuery.value,
      sort: sortBy.value,
      order: sortOrder.value
    })) {
      return;
    }

    void replaceBooksQuery({
      folder,
      page: normalizedPage,
      search: searchQuery.value,
      sort: sortBy.value,
      order: sortOrder.value
    });
  },
  { immediate: true }
);
</script>

<style scoped>
.batch-failures { margin: 0; padding-left: 20px; }

.breadcrumb-link {
  background: transparent;
  border: 0;
  border-radius: 4px;
  color: inherit;
  cursor: pointer;
  font-size: inherit;
  padding: 2px 4px;
}

.breadcrumb-link:hover {
  background: var(--surface-subtle);
  color: color-mix(in srgb, var(--text) 72%, var(--surface));
}

.breadcrumb-separator {
  opacity: 0.6;
}

.search-bar {
  display: flex;
  align-items: center;
  gap: 6px;
}

.search-input {
  width: 140px;
  padding: 0 28px 0 8px;
}

.search-input::-webkit-search-cancel-button {
  appearance: none;
}

.search-field {
  display: flex;
  position: relative;
}

.search-clear-btn {
  border: 0;
  color: var(--muted);
  inset: 0 0 0 auto;
  line-height: 1;
  position: absolute;
}

.search-clear-btn:hover {
  color: var(--text);
}

.sort-bar {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* The Reka SelectTrigger renders a <button>, so it needs the alignment and
   font a native <select> got for free while keeping the toolbar-control sizing. */
.sort-select {
  align-items: center;
  cursor: pointer;
  display: inline-flex;
  font-family: inherit;
  min-width: 100px;
  text-align: left;
}

.sort-label {
  clip-path: inset(50%);
  height: 1px;
  overflow: hidden;
  position: absolute;
  white-space: nowrap;
  width: 1px;
}

.sort-order-btn {
  align-items: center;
  display: inline-flex;
  justify-content: center;
  padding: 0;
  width: 32px;
}

.sort-order-icon {
  height: 16px;
  width: 16px;
}

.library-page {
  container-type: inline-size;
}

@container (max-width: 1000px) {
  .library-page :deep(.bookshelf-header) {
    align-items: stretch;
    flex-direction: column;
  }

  .library-page :deep(.bookshelf-toolbar) {
    justify-content: flex-start;
  }
}

.toolbar-actions-group {
  align-items: center;
  display: flex;
  flex: 0 0 auto;
  gap: 10px;
}

.library-more-trigger {
  min-width: 36px;
}

.shelf-refresh-status {
  color: var(--muted);
  font-size: 12px;
  margin: 0;
  padding: 0 10px 6px;
}

@media (max-width: 760px) {
  .all-books-meta {
    display: none;
  }

  .search-bar {
    flex: 1 1 calc(100% - 150px);
    min-width: 0;
  }

  .search-field {
    flex: 1 1 auto;
    min-width: 0;
  }

  .search-input {
    flex: 1 1 auto;
    min-width: 0;
    width: auto;
  }

  .sort-bar {
    flex: 1 1 auto;
  }

  .sort-select {
    flex: 1 1 auto;
    min-width: 92px;
  }
}
</style>
