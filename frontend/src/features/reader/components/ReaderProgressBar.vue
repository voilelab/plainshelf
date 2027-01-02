<template>
  <div class="reader-seek">
    <button
      class="button reader-seek-button"
      type="button"
      :aria-label="t('reader.seek.back')"
      :title="t('reader.seek.back')"
      :disabled="!canJumpBack"
      @click="emit('jumpBack')"
    >
      <Icon name="jump-back" />
    </button>
    <p v-if="status" class="reader-seek-status" role="status">{{ status }}</p>
    <div
      v-else
      ref="barRef"
      class="reader-seek-bar"
      role="slider"
      tabindex="0"
      :aria-label="t('reader.seek.label')"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="percent"
      :aria-valuetext="description"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="cancel"
      @lostpointercapture="cancel"
      @keydown="onKeydown"
      @keyup="commitKeys"
      @blur="onBlur"
    >
      <span ref="trackRef" class="reader-seek-track">
        <span class="reader-seek-fill" :style="{ width: position }"></span>
        <span v-for="tick in ticks" :key="tick" class="reader-seek-tick" :style="{ left: `${tick * 100}%` }"></span>
        <span class="reader-seek-thumb" :style="{ left: position }"></span>
      </span>
      <span
        v-if="draft !== null"
        class="reader-seek-preview"
        :style="{ left: position, transform: `translateX(-${fraction * 100}%)` }"
        aria-hidden="true"
      >{{ description }}</span>
    </div>
    <button
      class="button reader-seek-button"
      type="button"
      :aria-label="t('reader.seek.forward')"
      :title="t('reader.seek.forward')"
      :disabled="!canJumpForward"
      @click="emit('jumpForward')"
    >
      <Icon name="jump-forward" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import Icon from '@/components/Icon.vue';
import { chapterTicks, findSectionIndexByOffset } from '@/features/reader/utils/readerSections';
import type { ReaderSection } from '@/types/book';
import { useI18n } from '@/i18n';

const KEY_STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -10,
  PageUp: 10,
  Home: -100,
  End: 100
};

const props = defineProps<{
  sections: ReaderSection[];
  offset: number;
  total: number;
  canJumpBack: boolean;
  canJumpForward: boolean;
  status?: string;
}>();

const emit = defineEmits<{
  jump: [offset: number, byKeyboard: boolean];
  jumpBack: [];
  jumpForward: [];
}>();

const { t } = useI18n();
const barRef = ref<HTMLElement | null>(null);
const trackRef = ref<HTMLElement | null>(null);
const draft = ref<number | null>(null);
let pointerId: number | null = null;

const ticks = computed(() => chapterTicks(props.sections, props.total));
const fraction = computed(() =>
  draft.value ?? (props.total > 0 ? Math.max(0, Math.min(1, props.offset / props.total)) : 0)
);
const position = computed(() => `${fraction.value * 100}%`);
const percent = computed(() => Math.round(fraction.value * 100));
const description = computed(() => {
  const label = `${percent.value}%`;
  if (props.sections.length < 2) return label;
  const offset = draft.value === null ? props.offset : offsetAt(draft.value);
  const title = props.sections[findSectionIndexByOffset(props.sections, offset)].title;
  return title ? `${title} · ${label}` : label;
});

function offsetAt(value: number): number {
  return Math.round(value * props.total);
}

function fractionAt(event: PointerEvent): number {
  const bounds = trackRef.value!.getBoundingClientRect();
  return bounds.width > 0 ? Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)) : 0;
}

function cancel(): void {
  draft.value = null;
  pointerId = null;
}

function commit(byKeyboard: boolean): void {
  const target = draft.value;
  cancel();
  if (target !== null) emit('jump', offsetAt(target), byKeyboard);
}

function onPointerDown(event: PointerEvent): void {
  if (pointerId !== null || !event.isPrimary || event.button !== 0) return;
  pointerId = event.pointerId;
  barRef.value?.setPointerCapture(event.pointerId);
  draft.value = fractionAt(event);
}

function onPointerMove(event: PointerEvent): void {
  if (event.pointerId === pointerId) draft.value = fractionAt(event);
}

function onPointerUp(event: PointerEvent): void {
  if (event.pointerId !== pointerId) return;
  draft.value = fractionAt(event);
  commit(false);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && draft.value !== null) {
    event.preventDefault();
    event.stopPropagation();
    cancel();
    return;
  }
  const step = KEY_STEPS[event.key];
  if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  event.stopPropagation();
  if (pointerId !== null) return;
  draft.value = Math.max(0, Math.min(100, percent.value + step)) / 100;
}

function commitKeys(event: KeyboardEvent): void {
  if (pointerId === null && event.key in KEY_STEPS) commit(true);
}

function onBlur(): void {
  if (pointerId === null) cancel();
}
</script>

<style scoped>
.reader-seek {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
}

.reader-seek-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 32px;
  min-height: 32px;
  padding: 0;
  color: var(--reader-ink-soft);
}

.reader-seek-button:disabled {
  opacity: 0.4;
}

.reader-seek-button svg {
  width: 18px;
  height: 18px;
}

.reader-seek-status {
  margin: 0;
  color: var(--reader-muted);
  font-size: 0.85rem;
  line-height: 32px;
  text-align: center;
}

.reader-seek-bar {
  position: relative;
  display: flex;
  align-items: center;
  height: 32px;
  padding: 0 8px;
  border-radius: 8px;
  cursor: pointer;
  touch-action: none;
  user-select: none;
}

.reader-seek-bar:focus-visible {
  outline: 2px solid rgb(var(--accent-rgb) / 0.7);
  outline-offset: 2px;
}

.reader-seek-track {
  position: relative;
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: rgb(var(--reader-line-rgb) / 0.28);
}

.reader-seek-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 2px;
  background: rgb(var(--reader-line-rgb) / 0.7);
}

.reader-seek-tick {
  position: absolute;
  top: -3px;
  width: 1px;
  height: 10px;
  background: rgb(var(--reader-line-rgb) / 0.6);
}

.reader-seek-thumb {
  position: absolute;
  top: 50%;
  width: 14px;
  height: 14px;
  border: 2px solid var(--reader-paper);
  border-radius: 50%;
  background: var(--reader-ink-soft);
  transform: translate(-50%, -50%);
}

.reader-seek-preview {
  position: absolute;
  bottom: calc(100% + 6px);
  z-index: 50;
  max-width: 100%;
  overflow: hidden;
  padding: 5px 10px;
  border-radius: 8px;
  background: rgb(var(--reader-ink-rgb) / 0.9);
  color: var(--reader-on-ink);
  font-size: 0.84rem;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
}
</style>
