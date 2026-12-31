<template>
  <section class="series-order-editor" :aria-label="t('series.reorder.title')">
    <header class="series-order-header">
      <div>
        <h2 class="series-order-heading">{{ title }}</h2>
        <p class="series-order-hint">{{ t('series.reorder.hint') }}</p>
      </div>
      <div class="series-order-actions">
        <button type="button" class="button" data-testid="series-order-cancel" @click="emit('cancel')">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          class="button primary"
          data-testid="series-order-save"
          :disabled="!dirty || busy"
          @click="save"
        >
          {{ t('series.reorder.save') }}
        </button>
      </div>
    </header>

    <ol class="series-order-list" data-testid="series-order-list">
      <li
        v-for="(book, index) in draft"
        :key="book.id"
        class="series-order-row"
        :class="[{ dragging: dragIndex === index }, drop?.index === index ? `drop-${drop.side}` : undefined]"
        :data-book-id="book.id"
        draggable="true"
        @dragstart="onDragStart(index, $event)"
        @dragover.prevent="onDragOver(index, $event)"
        @dragleave="onDragLeave(index, $event)"
        @drop.prevent="onDrop(index, $event)"
        @dragend="clearDrag"
        @keydown.alt.up.prevent="move(index, index - 1)"
        @keydown.alt.down.prevent="move(index, index + 1)"
      >
        <span class="drag-handle" aria-hidden="true">⠿</span>
        <BookCoverImg class="series-order-cover" :book-id="book.id" :cover-url="book.cover_url" alt="" />
        <span class="series-order-index">{{ formatIndex(startIndex + index) }}</span>
        <span class="series-order-title">{{ book.title }}</span>
        <button
          type="button"
          class="icon-button"
          data-move="up"
          :disabled="index === 0"
          :aria-label="t('series.reorder.moveUp', { title: book.title })"
          @click="move(index, index - 1)"
        >↑</button>
        <button
          type="button"
          class="icon-button"
          data-move="down"
          :disabled="index === draft.length - 1"
          :aria-label="t('series.reorder.moveDown', { title: book.title })"
          @click="move(index, index + 1)"
        >↓</button>
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import BookCoverImg from '@/components/BookCoverImg.vue';
import { moveItem, rowDropDestination, seriesStartIndex, type RowDropSide } from '@/features/library/utils/seriesOrder';
import { useI18n } from '@/i18n';
import type { Book } from '@/types/book';

const props = defineProps<{
  title: string;
  books: Book[];
  busy: boolean;
}>();

const emit = defineEmits<{
  cancel: [];
  save: [orderedIds: string[], startIndex: number];
}>();

const { t } = useI18n();
const draft = ref<Book[]>([...props.books]);
const startIndex = seriesStartIndex(props.books);
const dragIndex = ref<number | null>(null);
const drop = ref<{ index: number; side: RowDropSide } | null>(null);

const dirty = computed(() => draft.value.some((book, index) => book.id !== props.books[index]?.id));

function formatIndex(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '');
}

async function move(from: number, to: number): Promise<void> {
  if (to < 0 || to >= draft.value.length) return;
  const id = draft.value[from]?.id;
  draft.value = moveItem(draft.value, from, to);
  await nextTick();
  const row = document.querySelector<HTMLElement>(`.series-order-row[data-book-id="${CSS.escape(id ?? '')}"]`);
  const button = row?.querySelector<HTMLButtonElement>(`[data-move="${to < from ? 'up' : 'down'}"]:not(:disabled)`)
    ?? row?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)');
  button?.focus();
}

function save(): void {
  if (!dirty.value || props.busy) return;
  emit('save', draft.value.map((book) => book.id), startIndex);
}

function onDragStart(index: number, event: DragEvent): void {
  dragIndex.value = index;
  event.dataTransfer?.setData('text/plain', String(index));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function dropSide(event: DragEvent): RowDropSide {
  if (!(event.currentTarget instanceof Element)) return 'before';
  const rect = event.currentTarget.getBoundingClientRect();
  return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
}

function onDragOver(index: number, event: DragEvent): void {
  if (dragIndex.value === null) return;
  drop.value = { index, side: dropSide(event) };
}

function onDragLeave(index: number, event: DragEvent): void {
  const row = event.currentTarget;
  if (row instanceof Node && event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) return;
  if (drop.value?.index === index) drop.value = null;
}

function onDrop(index: number, event: DragEvent): void {
  const from = dragIndex.value;
  const side = dropSide(event);
  clearDrag();
  if (from !== null) draft.value = moveItem(draft.value, from, rowDropDestination(from, index, side));
}

function clearDrag(): void {
  dragIndex.value = null;
  drop.value = null;
}
</script>

<style scoped>
.series-order-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.series-order-header {
  align-items: center;
  border-bottom: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  justify-content: space-between;
  min-height: 40px;
  padding-bottom: 8px;
}

.series-order-heading {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.02em;
  margin: 0;
}

.series-order-hint {
  color: var(--muted);
  font-size: 12px;
  margin: 4px 0 0;
}

.series-order-actions {
  display: flex;
  gap: 8px;
}

.series-order-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}

.series-order-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
}

.series-order-row.dragging {
  opacity: 0.4;
}

.series-order-row.drop-before::before,
.series-order-row.drop-after::after {
  content: '';
  position: absolute;
  left: 4px;
  right: 4px;
  height: 3px;
  border-radius: 2px;
  background: var(--accent);
  pointer-events: none;
}

.series-order-row.drop-before::before {
  top: -5px;
}

.series-order-row.drop-after::after {
  bottom: -5px;
}

.drag-handle {
  cursor: grab;
  color: var(--muted);
}

.series-order-cover {
  flex: 0 0 auto;
  width: 28px;
  aspect-ratio: 2 / 3;
  border: 1px solid var(--border);
  border-radius: 4px;
  object-fit: contain;
  background: var(--surface-sunken);
}

.series-order-index {
  min-width: 3ch;
  text-align: right;
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}

.series-order-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-button {
  min-width: 26px;
  height: 26px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
}
</style>
