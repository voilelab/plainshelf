<template>
  <div class="book-spine-view">
    <BookContextMenu
      v-for="{ book, name, volume, thickness } in spines"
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
      <div
        class="book-spine-slot"
        :class="{ 'is-selected': selectedIds.has(book.id), 'is-dragging': interactions.draggingBookId.value === book.id }"
      >
        <BookSelectionCheckbox
          v-if="selectable"
          :selected="selectedIds.has(book.id)"
          :label="t('bookCollection.selection.selectBook', { title: book.title })"
          @toggle="emit('toggle-selection', book.id)"
        />
        <button
          type="button"
          class="book-spine"
          :class="[`is-${thickness}`, { 'is-long-press-selectable': mobileSelection && selectable }]"
          :style="{ '--spine-bg': `var(--jacket-${jacketTone(book.id)})`, '--spine-step': spineHeightStep(book.id) }"
          :title="book.title"
          :draggable="selectable && !mobileSelection"
          :aria-pressed="selectable ? selectedIds.has(book.id) : undefined"
          @click="interactions.onClick($event, book.id)"
          @pointerdown="interactions.onPointerDown($event, book.id)"
          @pointermove="interactions.onPointerMove"
          @pointerup="interactions.cancelLongPress"
          @pointercancel="interactions.cancelLongPress"
          @dragstart="interactions.onDragStart($event, book)"
          @dragend="interactions.onDragEnd"
        >
          <span class="book-spine-title">{{ name }}</span>
          <BookNsfwBadge :book="book" class="book-spine-badge" />
          <BookDownloadBadge :state="book.download_state" class="book-spine-badge" />
          <span v-if="volume" class="book-spine-volume" :class="{ 'is-numeric': volume.numeric }">{{ volume.text }}</span>
        </button>
      </div>
    </BookContextMenu>
  </div>
</template>

<script setup lang="ts">
import type { Book } from '@/types/book';
import type { BookActivation } from '@/types/bookSelection';
import { computed, watch } from 'vue';
import { useI18n } from '@/i18n';
import BookContextMenu from './BookContextMenu.vue';
import BookDownloadBadge from './BookDownloadBadge.vue';
import BookNsfwBadge from './BookNsfwBadge.vue';
import BookSelectionCheckbox from './BookSelectionCheckbox.vue';
import { useBookItemInteractions } from '@/composables/useBookItemInteractions';
import { useCharCountIndex } from '@/composables/useCharCountIndex';
import { useShelfCapabilities } from '@/composables/useShelfCapabilities';
import { jacketTone, spineHeightStep, spineThickness, splitTitleVolume } from '@/utils/bookJacket';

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

const charCounts = useCharCountIndex();
const { charCount: charCountSupported } = useShelfCapabilities();

const spines = computed(() => props.books.map((book) => {
  const { name, volume } = splitTitleVolume(book.title);
  return { book, name, volume: volumeLabel(book, volume), thickness: spineThickness(charCountOf(book)) };
}));

function charCountOf(book: Book): number | undefined {
  return book.char_count ?? charCounts.counts.value.get(book.id);
}

function volumeLabel(book: Book, titleVolume: string): { text: string; numeric: boolean } | null {
  const text = titleVolume || (book.series ? String(book.series.index) : '');
  if (!text) return null;
  const number = /\d+(?:\.\d+)?/.exec(text)?.[0];
  return { text: number ?? text, numeric: number !== undefined };
}

watch(
  () => charCountSupported.value
    && props.books.some((book) => book.char_count === undefined && !charCounts.counts.value.has(book.id)),
  (missing) => {
    if (missing) void charCounts.refresh();
  },
  { immediate: true }
);
</script>

<style scoped>
.book-spine-view {
  --spine-row: 236px;
  --spine-board: 12px;
  --spine-gap: 34px;
  background: repeating-linear-gradient(
    180deg,
    transparent 0 var(--spine-row),
    var(--sidebar-active-bg) var(--spine-row) calc(var(--spine-row) + 4px),
    var(--sidebar-guide) calc(var(--spine-row) + 4px) calc(var(--spine-row) + var(--spine-board)),
    rgb(var(--shadow-rgb) / 0.1) calc(var(--spine-row) + var(--spine-board)),
    transparent calc(var(--spine-row) + var(--spine-board) + 10px) calc(var(--spine-row) + var(--spine-gap))
  );
  column-gap: 3px;
  display: flex;
  flex-wrap: wrap;
  padding: 0 14px;
}

.book-spine-slot {
  align-items: flex-end;
  display: flex;
  height: var(--spine-row);
  margin-bottom: var(--spine-gap);
  position: relative;
}

.book-spine {
  align-items: center;
  background:
    linear-gradient(
      90deg,
      rgb(var(--shadow-rgb) / 0.3),
      color-mix(in srgb, var(--jacket-ink) 10%, transparent) 22%,
      transparent 52%,
      rgb(var(--shadow-rgb) / 0.26)
    ),
    var(--spine-bg);
  border: 0;
  border-radius: 3px 3px 1px 1px;
  box-sizing: border-box;
  color: var(--jacket-ink);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  font-family: inherit;
  font-size: 15px;
  gap: 8px;
  height: calc(196px + var(--spine-step) * 6px);
  padding: 16px 0 12px;
  position: relative;
  text-align: start;
  transition:
    box-shadow var(--motion-fast) var(--ease-standard),
    transform var(--motion-fast) var(--ease-standard);
  width: 40px;
}

.book-spine.is-thin { font-size: 13px; width: 32px; }
.book-spine.is-slim { width: 38px; }
.book-spine.is-medium { width: 46px; }
.book-spine.is-thick { font-size: 17px; width: 56px; }
.book-spine.is-massive { font-size: 17px; width: 68px; }

.book-spine::before,
.book-spine::after {
  background: currentColor;
  content: '';
  height: 1px;
  inset-inline: 0;
  opacity: 0.45;
  position: absolute;
}

.book-spine::before { top: 8px; }
.book-spine::after { bottom: 6px; }

.book-spine-slot:hover .book-spine,
.book-spine-slot.is-selected .book-spine {
  box-shadow: 0 10px 18px rgb(var(--shadow-rgb) / 0.28);
  transform: translateY(-10px);
}

.book-spine-slot.is-selected .book-spine,
.book-spine:focus-visible {
  outline: 3px solid var(--accent);
  outline-offset: 1px;
  z-index: 1;
}

.book-spine-slot.is-dragging { opacity: 0.4; }

.book-spine-slot > .book-selection-checkbox {
  left: calc(50% - 12px);
  top: calc(100% - 196px - 46px);
}

.book-spine-slot > .book-selection-checkbox::after { inset-inline: -4px; }

.book-spine-title {
  flex: 1 1 auto;
  font-family: var(--font-display);
  font-weight: 600;
  letter-spacing: 0.04em;
  line-height: 1.2;
  min-height: 84px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  writing-mode: vertical-rl;
}

.book-spine-badge {
  font-family: var(--font-display);
  line-height: 1.2;
  max-width: none;
  padding: 6px 2px;
  writing-mode: vertical-rl;
}

.book-spine-badge[data-download-state] {
  flex-shrink: 1;
  min-height: 0;
}

.book-spine-badge :deep(.book-download-text) {
  min-height: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.book-spine-badge[data-download-state='downloaded'],
.book-spine-badge[data-download-state='not_downloaded'] {
  padding: 4px;
}

.book-spine-badge[data-download-state='not_downloaded'] :deep(.book-download-dot) {
  background: transparent;
  box-shadow: inset 0 0 0 1.5px var(--badge-color);
}

.book-spine-badge[data-download-state='downloaded'] :deep(.book-download-text),
.book-spine-badge[data-download-state='not_downloaded'] :deep(.book-download-text) {
  clip-path: inset(50%);
  height: 1px;
  overflow: hidden;
  position: absolute;
  width: 1px;
}

.book-spine-volume {
  flex: none;
  font-family: var(--font-display);
  font-size: 12px;
  letter-spacing: 0.08em;
  line-height: 1.2;
  writing-mode: vertical-rl;
}

.book-spine-volume.is-numeric {
  border-top: 1px solid currentColor;
  font-size: 11px;
  letter-spacing: 0;
  padding-top: 5px;
  writing-mode: horizontal-tb;
}

@media (max-width: 760px) {
  .book-spine-view { padding: 0 6px; }
}
</style>
