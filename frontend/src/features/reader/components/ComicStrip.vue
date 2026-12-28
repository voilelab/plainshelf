<template>
  <div
    ref="scroller"
    class="comic-strip"
    role="region"
    :aria-label="title"
    tabindex="0"
    @scroll.passive="onScroll"
    @keydown.home.exact.self.prevent="reachPageStart(0)"
    @keydown.end.exact.self.prevent="reachPageStart(pages.length - 1)"
  >
    <div class="comic-strip-pages" :style="{ width: `${width}px`, height: `${pagesHeight}px` }">
      <ComicStripPage
        v-for="pageIndex in windowIndices"
        :key="`${pageIndex}:${pages[pageIndex].name}`"
        :data-page-index="pageIndex"
        :style="{ top: `${offsets[pageIndex]}px`, height: `${offsets[pageIndex + 1] - offsets[pageIndex]}px` }"
        :book-id="bookId"
        :source-id="sourceId"
        :page="pages[pageIndex]"
        :index="pageIndex"
        @ratio="ratioKnown(pageIndex, $event)"
      />
    </div>
    <slot name="end" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import ComicStripPage from './ComicStripPage.vue';
import { STRIP_DEFAULT_RATIO, stripOffsets, stripPageAt, stripWidth, stripWindow } from '@/features/reader/utils/comicStrip';
import type { SourcePage } from '@/types/source';

const SCREEN_STEP = 0.9;

const props = defineProps<{
  bookId: string; sourceId: string; title: string; pages: SourcePage[]; index: number; zoom: number;
}>();
const emit = defineEmits<{ reach: [index: number] }>();

const scroller = ref<HTMLElement | null>(null);
const available = ref({ width: 0, height: 0 });
const ratios = reactive(new Map<number, number>());
const estimatedRatio = ref(STRIP_DEFAULT_RATIO);
const width = computed(() => stripWidth(available.value.width, props.zoom));
const offsets = computed(() => stripOffsets(props.pages.length, width.value, (index) => ratios.get(index) ?? estimatedRatio.value));
const pagesHeight = computed(() => offsets.value[props.pages.length]);

function ratioKnown(index: number, ratio: number): void {
  if (!ratios.size) estimatedRatio.value = ratio;
  ratios.set(index, ratio);
}

const anchor = ref({ index: props.index, fraction: 0 });
const anchorTop = computed(() => {
  const { index, fraction } = anchor.value;
  const start = offsets.value[index] ?? 0;
  return start + fraction * ((offsets.value[index + 1] ?? start) - start);
});
const windowIndices = computed(() => {
  const top = Math.max(0, Math.min(anchorTop.value, pagesHeight.value - available.value.height));
  return stripWindow(offsets.value, top, available.value.height);
});

let handledTop = 0;
let reachedIndex = props.index;

function scrollToAnchor(): void {
  const element = scroller.value;
  if (!element) return;
  if (Math.abs(element.scrollTop - anchorTop.value) > 1) element.scrollTop = anchorTop.value;
  handledTop = element.scrollTop;
}
watch([offsets, () => available.value.height], scrollToAnchor, { flush: 'post' });
function jumpTo(index: number): void {
  reachedIndex = index;
  anchor.value = { index, fraction: 0 };
  scrollToAnchor();
}
watch(() => props.index, (index) => {
  if (index !== reachedIndex) jumpTo(index);
}, { flush: 'post' });
function reachPageStart(index: number): void {
  const moved = index !== reachedIndex;
  jumpTo(index);
  if (moved) emit('reach', index);
}

function readPosition(element: HTMLElement): void {
  if (!props.pages.length) return;
  const top = element.scrollTop;
  handledTop = top;
  const index = stripPageAt(offsets.value, top + 1);
  const start = offsets.value[index];
  anchor.value = { index, fraction: (top - start) / (offsets.value[index + 1] - start) };
  const lastPageEndShown = top + element.clientHeight >= pagesHeight.value - 1;
  const reached = lastPageEndShown ? props.pages.length - 1 : index;
  if (reached === reachedIndex) return;
  reachedIndex = reached;
  emit('reach', reached);
}
function onScroll(): void {
  const element = scroller.value;
  if (element && Math.abs(element.scrollTop - handledTop) > 1) readPosition(element);
}
function turn(next: boolean): void {
  const element = scroller.value;
  if (!element) return;
  element.scrollTop += (next ? 1 : -1) * element.clientHeight * SCREEN_STEP;
  readPosition(element);
}
defineExpose({ turn });

function measure(): void {
  const element = scroller.value;
  if (element) available.value = { width: element.clientWidth, height: element.clientHeight };
}
let resizeObserver: ResizeObserver | null = null;
onMounted(() => {
  measure();
  scroller.value?.focus({ preventScroll: true });
  if (typeof ResizeObserver === 'undefined' || !scroller.value) return;
  resizeObserver = new ResizeObserver(measure);
  resizeObserver.observe(scroller.value);
});
onBeforeUnmount(() => resizeObserver?.disconnect());
</script>

<style scoped>
.comic-strip {
  height: 100%;
  overflow: auto;
  overflow-anchor: none;
  overscroll-behavior: contain;
}
.comic-strip:focus-visible { outline-offset: -2px; }
.comic-strip-pages { position: relative; margin: 0 auto; }
</style>
