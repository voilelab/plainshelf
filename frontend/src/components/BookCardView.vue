<template>
  <div class="book-card-grid">
    <BookContextMenu
      v-for="book in books"
      :key="book.id"
      :book-id="book.id"
      :format="book.format"
      :selected-ids="selectedIds"
      :can-open-book-folder="canOpenBookFolder"
      :read-only="readOnly"
      :disabled="mobileSelection && selectable"
      @activate="emit('activate', $event)"
      @batch-move="emit('batch-move')"
      @batch-delete="emit('batch-delete')"
      @edit="emit('edit', $event)"
      @read="emit('read', $event)"
      @open-book-folder="emit('open-book-folder', $event)"
      @download="emit('download', $event)"
      @delete="emit('delete', $event)"
    >
      <article
        class="book-card-view panel"
        :class="{ 'is-dragging': interactions.draggingBookId.value === book.id, 'is-selected': selectedIds.has(book.id), 'is-long-press-selectable': mobileSelection && selectable }"
        :draggable="selectable && !mobileSelection"
        :aria-selected="selectedIds.has(book.id)"
        @click="interactions.onClick($event, book.id)"
        @pointerdown="interactions.onPointerDown($event, book.id)"
        @pointermove="interactions.onPointerMove"
        @pointerup="interactions.cancelLongPress"
        @pointercancel="interactions.cancelLongPress"
        @dragstart="interactions.onDragStart($event, book)"
        @dragend="interactions.onDragEnd"
      >
        <BookSelectionCheckbox
          v-if="selectable"
          :selected="selectedIds.has(book.id)"
          :label="t('bookCollection.selection.selectBook', { title: book.title })"
          @toggle="emit('toggle-selection', book.id)"
        />
        <div class="book-card-cover-slot">
          <BookCoverImg
            :book-id="book.id"
            :cover-url="book.cover_url"
            :alt="book.title"
            :series-index="book.series?.index"
            class="book-card-cover"
          />
          <BookDownloadBadge :state="book.download_state" class="book-card-download" />
          <BookSeriesBadge :book="book" class="book-card-series" />
        </div>

        <div class="book-card-body">
          <div class="book-card-folder-row">
            <p class="book-card-folder">{{ folderLabel(book) }}</p>
            <BookNsfwBadge :book="book" />
          </div>
          <h3 class="book-card-title" :title="book.title">{{ book.title }}</h3>
          <p v-if="summaries.get(book.id)" class="book-card-summary">{{ summaries.get(book.id) }}</p>
          <p class="book-card-meta">
            <span v-if="book.authors?.length">{{ book.authors[0] }}</span>
            <span v-if="book.language">{{ book.language.toUpperCase() }}</span>
            <span>{{ primaryDateLabel(book) }}</span>
          </p>
        </div>
      </article>
    </BookContextMenu>
  </div>
</template>

<script setup lang="ts">
import BookContextMenu from './BookContextMenu.vue';
import BookCoverImg from './BookCoverImg.vue';
import BookDownloadBadge from './BookDownloadBadge.vue';
import BookNsfwBadge from './BookNsfwBadge.vue';
import BookSeriesBadge from './BookSeriesBadge.vue';
import BookSelectionCheckbox from './BookSelectionCheckbox.vue';
import { useBookItemInteractions } from '@/composables/useBookItemInteractions';
import { useBookSummaries } from '@/composables/useBookSummaries';
import type { Book } from '@/types/book';
import type { BookActivation } from '@/types/bookSelection';
import { getFolderPath, folderPathLabel } from '@/utils/folders';
import { formatDateLabel } from '@/utils/date';
import { useI18n } from '@/i18n';

const props = withDefaults(defineProps<{
  books: Book[];
  canOpenBookFolder?: boolean;
  readOnly?: boolean;
  selectable?: boolean;
  mobileSelection?: boolean;
  selectedIds?: ReadonlySet<string>;
}>(), {
  canOpenBookFolder: false,
  readOnly: false,
  selectable: false,
  mobileSelection: false,
  selectedIds: () => new Set<string>()
});

const emit = defineEmits<{
  (event: 'activate', payload: BookActivation): void;
  (event: 'toggle-selection', id: string): void;
  (event: 'long-press', id: string): void;
  (event: 'batch-move'): void;
  (event: 'batch-delete'): void;
  (event: 'edit', id: string): void;
  (event: 'read', id: string): void;
  (event: 'open-book-folder', id: string): void;
  (event: 'download', id: string): void;
  (event: 'delete', id: string): void;
}>();

const { t } = useI18n();
const interactions = useBookItemInteractions({
  mobile: () => props.mobileSelection,
  selectedIds: () => props.selectedIds,
  onActivate: (payload) => emit('activate', payload),
  onLongPress: (id) => emit('long-press', id)
});

function folderLabel(book: Book): string {
  const path = getFolderPath(book);
  return folderPathLabel(path);
}

const summaries = useBookSummaries(() => props.books);

function primaryDateLabel(book: Book): string {
  const rawValue = book.updated_at || book.published_at || book.created_at;
  return rawValue ? formatDateLabel(rawValue) : t('bookCollection.noDate');
}

</script>

<style scoped>
.book-card-grid {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
}

.book-card-view {
  position: relative;
  cursor: pointer;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-height: 100%;
  overflow: hidden;
  transition:
    border-color var(--motion-fast) var(--ease-standard),
    box-shadow var(--motion-fast) var(--ease-standard),
    transform var(--motion-fast) var(--ease-standard);
}

.book-card-view.is-selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent);
}

.book-card-view:hover {
  border-color: var(--border-strong);
  box-shadow: 0 10px 26px rgb(var(--shadow-rgb) / 0.08);
  transform: translateY(-2px);
}

.book-card-view.is-selected:hover {
  border-color: var(--accent);
  box-shadow:
    0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent),
    0 10px 26px rgb(var(--shadow-rgb) / 0.08);
}

.book-card-view.is-dragging {
  opacity: 0.35;
  transform: scale(0.92);
  transform-origin: center;
  transition:
    opacity var(--motion-fast) var(--ease-standard),
    transform var(--motion-fast) var(--ease-standard);
}

.book-card-cover-slot {
  position: relative;
}

.book-card-cover {
  aspect-ratio: 2 / 3;
  background: var(--surface-sunken);
  display: block;
  object-fit: contain;
  width: 100%;
}

/* Over the cover, opposite the selection checkbox (top-left, styles.css), so
   neither the cover nor the body grid row has to give up space for it. */
.book-card-download {
  /* Anchored right, so its own max-width has to stop at the cover's left inset;
     the card clips its overflow and would otherwise cut the label's start off. */
  max-width: calc(100% - 16px);
  position: absolute;
  right: 8px;
  top: 8px;
  z-index: 2;
}

.book-card-series {
  bottom: 8px;
  left: 8px;
  max-width: calc(100% - 16px);
  position: absolute;
  z-index: 2;
}

/* The badge shares the folder line rather than a row of its own: the card body
   is a fixed-height grid and an extra row would shorten the title and summary
   on every card, marked or not. */
.book-card-folder-row {
  align-items: center;
  display: flex;
  gap: 6px;
  justify-content: space-between;
  min-width: 0;
}

.book-card-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
}

.book-card-folder {
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  margin: 0;
  text-transform: uppercase;
}

.book-card-title {
  display: -webkit-box;
  font-family: var(--font-display);
  font-size: 15px;
  line-height: 1.35;
  margin: 0;
  min-height: 40px;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.book-card-summary {
  color: var(--muted);
  display: -webkit-box;
  flex: 1 1 auto;
  font-size: 13px;
  line-height: 1.45;
  margin: 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
}

.book-card-meta {
  color: var(--muted);
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: auto 0 0;
  font-size: 12px;
}

.book-card-meta span:not(:last-child)::after {
  content: '·';
  margin-left: 8px;
}

@media (max-width: 560px) {
  .book-card-grid {
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  }
}

</style>
