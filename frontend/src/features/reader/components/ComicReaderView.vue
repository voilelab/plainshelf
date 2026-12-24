<template>
  <section class="comic-reader" data-reader-variant="comic" :data-page-direction="direction">
    <header class="comic-toolbar">
      <button v-if="showBackNavigation" class="button" type="button" @click="emit('back')">{{ t('common.back') }}</button>
      <button v-if="showBackNavigation" class="button" type="button" @click="emit('openBookDetail')">{{ t('reader.showBookDetail') }}</button>
      <strong>{{ title }}</strong>
      <span class="comic-count" aria-live="polite">{{ atEnd ? t('reader.seriesEnd.label') : `${pageRange} / ${pages.length}` }}</span>
      <div class="comic-size" role="group" :aria-label="t('reader.comic.pageSize')">
        <select class="input comic-fit" :value="fit" :aria-label="t('reader.comic.pageSize')" @change="setFit(($event.target as HTMLSelectElement).value)">
          <option v-for="option in fitOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
        <button class="button" type="button" :disabled="zoom <= COMIC_ZOOM_MIN" :aria-label="t('reader.comic.zoomOut')" @click="zoomOut">−</button>
        <button class="button comic-zoom" type="button" :aria-label="t('reader.comic.resetZoom', { zoom })" @click="resetZoom">{{ zoom }}%</button>
        <button class="button" type="button" :disabled="zoom >= COMIC_ZOOM_MAX" :aria-label="t('reader.comic.zoomIn')" @click="zoomIn">+</button>
      </div>
      <div v-if="wideWindow" class="comic-spread-options">
        <button class="button" :class="{ primary: twoPages }" type="button" :aria-pressed="twoPages" @click="toggleTwoPages">{{ t('reader.comic.twoPages') }}</button>
        <button v-if="twoPages" class="button" :class="{ primary: firstPageAlone }" type="button" :aria-pressed="firstPageAlone" @click="toggleFirstPageAlone">{{ t('reader.comic.firstPageAlone') }}</button>
      </div>
      <button
        v-if="canSetCover"
        class="button"
        type="button"
        :disabled="loading || !!error || settingCover || !isSpreadShown || coverIndex === undefined"
        @click="coverIndex !== undefined && emit('set-cover', coverIndex)"
      >
        {{ settingCover ? t('bookDetail.cover.uploading') : t('reader.comic.setCover') }}
      </button>
    </header>
    <p v-if="saveError" role="status">{{ t('reader.autosaveFailed') }}</p>
    <p v-if="coverStatus" class="comic-cover-status" role="status">{{ coverStatus }}</p>
    <div v-if="loading" class="comic-status" role="status">{{ t('reader.loadingContent') }}</div>
    <div v-else-if="error" class="comic-status" role="alert">
      <p>{{ error }}</p>
      <button class="button" type="button" @click="emit('retry')">{{ t('common.retry') }}</button>
      <slot name="error-actions" />
    </div>
    <div
      v-else
      ref="viewport"
      class="comic-viewport"
      :class="{ 'comic-viewport-spread': !atEnd && displayed.length === 2 }"
      @click="onClick"
      @touchstart.passive="onTouchStart"
      @touchmove.passive="onTouchMove"
      @touchend.passive="onTouchEnd"
      @touchcancel="cancelTouch"
    >
      <p v-if="!pages.length" class="comic-status">{{ t('reader.comic.empty') }}</p>
      <div v-if="atEnd" class="comic-end"><slot name="end" /></div>
      <template v-for="pageIndex in windowIndices" :key="`${pageIndex}:${pages[pageIndex].name}`">
        <PdfPageCanvas
          v-if="pdfDocument"
          v-show="!atEnd && displayed.includes(pageIndex)"
          :class="pageSideClass(pageIndex)"
          :data-page-index="pageIndex"
          :document="pdfDocument"
          :page="pages[pageIndex]"
          :index="pageIndex"
          :viewport="pageArea(pageIndex)"
          :fit="fit"
          :zoom="zoom"
          @ready="pageReady(pageIndex)"
        />
        <ComicPageImage
          v-else
          v-show="!atEnd && displayed.includes(pageIndex)"
          :class="pageSideClass(pageIndex)"
          :data-page-index="pageIndex"
          :book-id="bookId"
          :source-id="sourceId"
          :page="pages[pageIndex]"
          :index="pageIndex"
          :viewport="pageArea(pageIndex)"
          :fit="fit"
          :zoom="zoom"
          @ready="pageReady(pageIndex)"
        />
      </template>
    </div>
    <footer class="comic-navigation">
      <div class="comic-buttons" :class="{ 'comic-buttons-rtl': direction === 'rtl' }">
        <button class="button" type="button" :disabled="loading || !!error || !pages.length || (firstShown <= 0 && !atEnd)" @click="turn(false)">{{ t('common.prev') }}</button>
        <label class="comic-progress">
          <span>{{ t('reader.progress', { percent }) }}</span>
          <input
            type="range" min="0" :max="Math.max(0, pages.length - 1)" :value="index"
            :disabled="loading || !!error || pages.length < 2" :dir="direction" :aria-label="t('reader.comic.choosePage')"
            @input="emit('select', Number(($event.target as HTMLInputElement).value))"
          />
        </label>
        <button class="button" type="button" :disabled="loading || !!error || !pages.length || (isLastPage && (atEnd || !$slots.end))" @click="turn(true)">{{ t('common.next') }}</button>
      </div>
      <span class="comic-hint">{{ t(direction === 'rtl' ? 'reader.comic.hintRtl' : 'reader.comic.hintLtr') }}</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useSlots, watch } from 'vue';
import ComicPageImage from './ComicPageImage.vue';
import PdfPageCanvas from './PdfPageCanvas.vue';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { SourcePage } from '@/types/source';
import { useComicPageSize } from '@/features/reader/composables/useComicPageSize';
import { useComicSpread } from '@/features/reader/composables/useComicSpread';
import { comicSpread } from '@/features/reader/utils/comicSpread';
import { COMIC_ZOOM_MAX, COMIC_ZOOM_MIN } from '@/features/reader/utils/comicPageSize';
import { playPageTurn } from '@/features/reader/utils/pageTurn';
import { usePageTurnPreference } from '@/composables/usePageTurnPreference';
import { classifyReaderGesture, isReaderInteractiveTarget } from '@/features/reader/utils/mobileReaderGestures';
import { useI18n } from '@/i18n';

const props = defineProps<{
  bookId: string; sourceId: string; title: string; pages: SourcePage[]; index: number;
  direction: 'ltr' | 'rtl'; percent: number; loading: boolean; error: string; saveError: string;
  showBackNavigation: boolean; canSetCover?: boolean; settingCover?: boolean; coverStatus?: string;
  pdfDocument?: PDFDocumentProxy | null;
}>();
const emit = defineEmits<{ back: []; openBookDetail: []; retry: []; previous: []; next: []; select: [index: number]; 'set-cover': [index: number] }>();
const { t } = useI18n();
const viewport = ref<HTMLElement | null>(null);
const viewportSize = ref({ width: 0, height: 0 });
const wideWindow = ref(false);
const { twoPages, firstPageAlone, toggleTwoPages, toggleFirstPageAlone } = useComicSpread();
const pairsPages = computed(() => twoPages.value && wideWindow.value);
function spreadOf(index: number): number[] {
  return comicSpread(index, props.pages.length, pairsPages.value, firstPageAlone.value);
}
const spread = computed(() => spreadOf(props.index));
const displayed = ref(spread.value);
const firstShown = computed(() => spread.value[0] ?? 0);
const lastShown = computed(() => spread.value.at(-1) ?? 0);
const isLastPage = computed(() => lastShown.value >= props.pages.length - 1);
const pageRange = computed(() => spread.value.length ? spread.value.map((index) => index + 1).join('–') : '0');
const isSpreadShown = computed(() => displayed.value.join() === spread.value.join());
const coverIndex = computed(() => displayed.value.find((index) => props.pages[index] && !props.pages[index].missing));
function pageArea(index: number): { width: number; height: number } {
  const { width, height } = viewportSize.value;
  return spreadOf(index).length === 2 ? { width: Math.floor(width / 2), height } : viewportSize.value;
}
function pageSideClass(index: number): string | undefined {
  const pair = spreadOf(index);
  if (pair.length !== 2) return undefined;
  return (index === pair[0]) === (props.direction === 'ltr') ? 'comic-page-left' : 'comic-page-right';
}
const { fit, zoom, setFit, zoomIn, zoomOut, resetZoom } = useComicPageSize();
const fitOptions = computed(() => [
  { value: 'fit-height', label: t('reader.comic.fitHeight') },
  { value: 'fit-width', label: t('reader.comic.fitWidth') },
  { value: 'original', label: t('reader.comic.original') }
]);
function measureWindow(): void {
  wideWindow.value = window.innerWidth > window.innerHeight;
}
measureWindow();
function measureViewport(): void {
  if (viewport.value) viewportSize.value = { width: viewport.value.clientWidth, height: viewport.value.clientHeight };
}
let resizeObserver: ResizeObserver | null = null;
watch(viewport, (element) => {
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (!element) return;
  measureViewport();
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(measureViewport);
    resizeObserver.observe(element);
  }
}, { flush: 'post' });
function scrollToPageStart(): void {
  const element = viewport.value;
  if (!element) return;
  element.scrollTop = 0;
  element.scrollLeft = props.direction === 'rtl' ? element.scrollWidth - element.clientWidth : 0;
}
watch([displayed, fit], () => { void nextTick(scrollToPageStart); });
const { animatePageTurns } = usePageTurnPreference();
let requestedTurn: 'forward' | 'backward' | null = null;
watch(displayed, (indices) => {
  const turned = requestedTurn;
  requestedTurn = null;
  if (!turned || !animatePageTurns.value) return;
  void nextTick(() => {
    for (const index of indices) {
      const content = viewport.value?.querySelector(`[data-page-index="${index}"] > *`) ?? null;
      playPageTurn(content, (turned === 'forward') === (props.direction === 'ltr') ? 'from-right' : 'from-left');
    }
  });
});
function isTextEntry(element: Element | null): boolean {
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
    || element?.getAttribute('contenteditable') === 'true';
}
function onKeydown(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey || event.altKey || isTextEntry(document.activeElement)) return;
  if (event.key === '+' || event.key === '=') zoomIn();
  else if (event.key === '-') zoomOut();
  else if (event.key === '0') resetZoom();
  else return;
  event.preventDefault();
}
onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  window.addEventListener('resize', measureWindow);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  window.removeEventListener('resize', measureWindow);
  resizeObserver?.disconnect();
});
function browserZoomed(): boolean {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}
function pansHorizontally(): boolean {
  return !!viewport.value && viewport.value.scrollWidth > viewport.value.clientWidth + 1;
}
const readyPages = new Set<number>();
const windowIndices = computed(() => {
  const indices = new Set<number>();
  for (let i = Math.max(0, firstShown.value - 2); i <= Math.min(props.pages.length - 1, lastShown.value + 2); i++) indices.add(i);
  for (const index of displayed.value) if (index < props.pages.length) indices.add(index);
  return [...indices];
});
watch(windowIndices, (indices) => {
  for (const index of readyPages) if (!indices.includes(index)) readyPages.delete(index);
});
function isSpreadReady(): boolean {
  return spread.value.every((index) => readyPages.has(index));
}
function showSpread(): void {
  if (!isSpreadShown.value) displayed.value = spread.value;
}
watch(spread, () => {
  if (!displayed.value.length || isSpreadReady()) showSpread();
});
function pageReady(index: number): void {
  readyPages.add(index);
  if (!spread.value.includes(index) || !isSpreadReady()) return;
  showSpread();
  void nextTick(scrollToPageStart);
}
watch([spread, () => props.loading], ([pair, loading]) => {
  if (!loading && pair.length === 2 && isLastPage.value && props.index !== lastShown.value) emit('select', lastShown.value);
}, { immediate: true, flush: 'post' });
const slots = useSlots();
const atEnd = ref(false);
watch(() => props.index, () => { atEnd.value = false; });
function turn(next: boolean): void {
  if (props.loading || props.error) return;
  if (atEnd.value) { if (!next) atEnd.value = false; return; }
  if (next) {
    if (!isLastPage.value) {
      requestedTurn = 'forward';
      if (pairsPages.value) emit('select', lastShown.value + 1);
      else emit('next');
    } else if (props.pages.length && slots.end) atEnd.value = true;
  } else if (firstShown.value > 0) {
    requestedTurn = 'backward';
    if (pairsPages.value) emit('select', spreadOf(firstShown.value - 1)[0]);
    else emit('previous');
  }
}
defineExpose({ turn });
function onClick(event: MouseEvent): void {
  if (performance.now() < ignoreClickUntil || !viewport.value || browserZoomed()) return;
  if (isReaderInteractiveTarget(event.target)) return;
  const bounds = viewport.value.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width;
  if (x < 0.3 || x > 0.7) turn((x < 0.3) === (props.direction === 'rtl'));
}
let touch: { id: number; x: number; y: number; time: number; maxMovement: number } | null = null;
let ignoreClickUntil = 0;
function cancelTouch(): void { touch = null; }
function onTouchStart(event: TouchEvent): void {
  ignoreClickUntil = performance.now() + 800;
  const first = event.touches.item(0);
  touch = event.touches.length === 1 && first ? { id: first.identifier, x: first.clientX, y: first.clientY, time: performance.now(), maxMovement: 0 } : null;
}
function onTouchMove(event: TouchEvent): void {
  if (event.touches.length !== 1) cancelTouch();
  if (!touch) return;
  const current = Array.from(event.touches).find((item) => item.identifier === touch!.id);
  if (current) touch.maxMovement = Math.max(touch.maxMovement, Math.hypot(current.clientX - touch.x, current.clientY - touch.y));
}
function onTouchEnd(event: TouchEvent): void {
  ignoreClickUntil = performance.now() + 800;
  const start = touch;
  cancelTouch();
  if (!start || event.touches.length) return;
  const end = Array.from(event.changedTouches).find((item) => item.identifier === start.id);
  if (!end || !viewport.value || browserZoomed() || isReaderInteractiveTarget(event.target)) return;
  const dx = end.clientX - start.x;
  const dy = end.clientY - start.y;
  const gesture = classifyReaderGesture({ deltaX: dx, deltaY: dy, maxMovement: Math.max(start.maxMovement, Math.hypot(dx, dy)), durationMs: performance.now() - start.time });
  if (gesture === 'next' || gesture === 'previous') {
    if (!pansHorizontally()) turn((gesture === 'next') === (props.direction === 'ltr'));
  } else if (gesture === 'tap') {
    const bounds = viewport.value.getBoundingClientRect();
    const x = (end.clientX - bounds.left) / bounds.width;
    if (x < 0.3 || x > 0.7) turn((x < 0.3) === (props.direction === 'rtl'));
  }
}
</script>

<style scoped>
.comic-reader {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--comic-bg);
  color: var(--comic-text);
}
.comic-toolbar, .comic-navigation { padding: 8px max(12px, env(safe-area-inset-right)) 8px max(12px, env(safe-area-inset-left)); }
.comic-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding-top: max(8px, env(safe-area-inset-top)); }
.comic-toolbar strong { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.comic-count { white-space: nowrap; }
.comic-cover-status { margin: 0; padding: 0 12px; font-size: 0.85rem; }
.comic-viewport { flex: 1; min-height: 0; display: grid; overflow: auto; overscroll-behavior: contain; touch-action: pan-x pan-y pinch-zoom; }
.comic-viewport-spread { grid-template-columns: 1fr 1fr; }
.comic-viewport-spread > .comic-page-left { grid-area: 1 / 1; }
.comic-viewport-spread > .comic-page-right { grid-area: 1 / 2; }
.comic-page-left > :deep(:is(img, canvas)) { margin-right: 0; }
.comic-page-right > :deep(:is(img, canvas)) { margin-left: 0; }
.comic-spread-options { display: flex; gap: 4px; }
.comic-size { display: flex; align-items: center; gap: 4px; }
.comic-size .input { width: auto; padding: 6px 8px; }
.comic-size .button { min-width: 36px; }
.comic-zoom { font-variant-numeric: tabular-nums; }
.comic-status { margin: auto; text-align: center; }
.comic-end { margin: auto; width: 100%; }
.comic-buttons { display: flex; align-items: center; justify-content: center; gap: 12px; }
.comic-buttons-rtl { flex-direction: row-reverse; }
.comic-buttons .button { min-height: 44px; }
.comic-progress { flex: 1; max-width: 600px; text-align: center; font-size: 0.8rem; }
.comic-progress input { display: block; width: 100%; }
.comic-navigation { padding-bottom: max(8px, env(safe-area-inset-bottom)); }
.comic-hint { display: block; text-align: center; font-size: 0.75rem; color: var(--comic-muted); margin-top: 4px; }
</style>
