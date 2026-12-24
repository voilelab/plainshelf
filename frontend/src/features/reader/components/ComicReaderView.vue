<template>
  <section class="comic-reader" :class="{ 'comic-reader-immersive': immersive }" data-reader-variant="comic" :data-page-direction="direction">
    <div class="comic-chrome comic-chrome-top">
      <Transition name="comic-chrome">
        <header v-show="chromeVisible" class="comic-toolbar">
          <button v-if="showBackNavigation" class="button" type="button" @click="emit('back')">{{ t('common.back') }}</button>
          <button v-if="showBackNavigation" class="button" type="button" @click="emit('openBookDetail')">{{ t('reader.showBookDetail') }}</button>
          <strong>{{ title }}</strong>
          <span class="comic-count" :aria-live="immersive ? undefined : 'polite'">{{ pageCount }}</span>
          <button v-if="immersive" class="button comic-help" type="button" :aria-label="t('reader.mobile.showGestureHint')" @click="showHint">?</button>
          <div class="comic-size" role="group" :aria-label="t('reader.comic.pageSize')">
            <select class="input comic-fit" :value="fit" :aria-label="t('reader.comic.pageSize')" @change="setFit(($event.target as HTMLSelectElement).value)">
              <option v-for="option in fitOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
            <button class="button" type="button" :disabled="zoom <= COMIC_ZOOM_MIN" :aria-label="t('reader.comic.zoomOut')" @click="zoomOut">−</button>
            <button class="button comic-zoom" type="button" :aria-label="t('reader.comic.resetZoom', { zoom })" @click="resetZoom">{{ zoom }}%</button>
            <button class="button" type="button" :disabled="zoom >= COMIC_ZOOM_MAX" :aria-label="t('reader.comic.zoomIn')" @click="zoomIn">+</button>
          </div>
          <button
            v-if="canSetCover"
            class="button"
            type="button"
            :disabled="loading || !!error || settingCover || displayedIndex !== index || !pages[index] || pages[index].missing"
            @click="emit('set-cover', displayedIndex)"
          >
            {{ settingCover ? t('bookDetail.cover.uploading') : t('reader.comic.setCover') }}
          </button>
        </header>
      </Transition>
      <p v-if="saveError" class="comic-message" role="status">{{ t('reader.autosaveFailed') }}</p>
      <p v-if="coverStatus && !coverStatusExpired" class="comic-message comic-cover-status" role="status">{{ coverStatus }}</p>
    </div>
    <p v-if="immersive" class="comic-live" aria-live="polite">{{ pageCount }}</p>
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
          v-show="!atEnd && pageIndex === displayedIndex"
          :data-page-index="pageIndex"
          :document="pdfDocument"
          :page="pages[pageIndex]"
          :index="pageIndex"
          :viewport="viewportSize"
          :fit="fit"
          :zoom="zoom"
          @ready="pageReady(pageIndex)"
        />
        <ComicPageImage
          v-else
          v-show="!atEnd && pageIndex === displayedIndex"
          :data-page-index="pageIndex"
          :book-id="bookId"
          :source-id="sourceId"
          :page="pages[pageIndex]"
          :index="pageIndex"
          :viewport="viewportSize"
          :fit="fit"
          :zoom="zoom"
          @ready="pageReady(pageIndex)"
        />
      </template>
    </div>
    <div class="comic-chrome comic-chrome-bottom">
      <Transition name="comic-chrome">
        <p v-if="showGestureHint" class="comic-message comic-gesture-hint" role="status">{{ t('reader.mobile.pagedGestureHint') }}</p>
      </Transition>
      <Transition name="comic-chrome">
        <footer v-show="chromeVisible" class="comic-navigation">
          <div class="comic-buttons" :class="{ 'comic-buttons-rtl': direction === 'rtl' }">
            <button class="button" type="button" :disabled="loading || !!error || !pages.length || (index <= 0 && !atEnd)" @click="turn(false)">{{ t('common.prev') }}</button>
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
      </Transition>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useSlots, watch } from 'vue';
import ComicPageImage from './ComicPageImage.vue';
import PdfPageCanvas from './PdfPageCanvas.vue';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { SourcePage } from '@/types/source';
import { useComicPageSize } from '@/features/reader/composables/useComicPageSize';
import { useGestureHint } from '@/features/reader/composables/useGestureHint';
import { COMIC_ZOOM_MAX, COMIC_ZOOM_MIN } from '@/features/reader/utils/comicPageSize';
import { playPageTurn } from '@/features/reader/utils/pageTurn';
import { usePageTurnPreference } from '@/composables/usePageTurnPreference';
import { classifyReaderGesture, isReaderInteractiveTarget } from '@/features/reader/utils/mobileReaderGestures';
import { useI18n } from '@/i18n';

const GESTURE_HINT_STORAGE_KEY = 'reader-comic-gesture-hint-seen';
const COVER_STATUS_DURATION_MS = 4_000;

const props = defineProps<{
  bookId: string; sourceId: string; title: string; pages: SourcePage[]; index: number;
  direction: 'ltr' | 'rtl'; percent: number; loading: boolean; error: string; saveError: string;
  showBackNavigation: boolean; canSetCover?: boolean; settingCover?: boolean; coverStatus?: string;
  pdfDocument?: PDFDocumentProxy | null; immersive?: boolean;
}>();
const emit = defineEmits<{ back: []; openBookDetail: []; retry: []; previous: []; next: []; select: [index: number]; 'set-cover': [index: number] }>();
const { t } = useI18n();
const viewport = ref<HTMLElement | null>(null);
const displayedIndex = ref(props.index);
const viewportSize = ref({ width: 0, height: 0 });
const { fit, zoom, setFit, zoomIn, zoomOut, resetZoom } = useComicPageSize();
const fitOptions = computed(() => [
  { value: 'fit-height', label: t('reader.comic.fitHeight') },
  { value: 'fit-width', label: t('reader.comic.fitWidth') },
  { value: 'original', label: t('reader.comic.original') }
]);
const { showGestureHint, showHint, clearHint, showHintOnce } = useGestureHint(GESTURE_HINT_STORAGE_KEY);
const chromeOpened = ref(false);
const hasReadablePage = computed(() => !props.loading && !props.error && props.pages.length > 0);
const chromeVisible = computed(() => !props.immersive || !hasReadablePage.value || chromeOpened.value);
watch(() => props.immersive && hasReadablePage.value, (reading) => {
  if (reading) showHintOnce();
}, { immediate: true });
const coverStatusExpired = ref(false);
let coverStatusTimer: ReturnType<typeof setTimeout> | undefined;
watch(() => [props.coverStatus, props.immersive], () => {
  clearTimeout(coverStatusTimer);
  coverStatusExpired.value = false;
  if (props.immersive && props.coverStatus) {
    coverStatusTimer = setTimeout(() => { coverStatusExpired.value = true; }, COVER_STATUS_DURATION_MS);
  }
}, { immediate: true });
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
watch([displayedIndex, fit], () => { void nextTick(scrollToPageStart); });
const { animatePageTurns } = usePageTurnPreference();
let requestedTurn: 'forward' | 'backward' | null = null;
watch(displayedIndex, (index) => {
  const turned = requestedTurn;
  requestedTurn = null;
  if (!turned || !animatePageTurns.value) return;
  void nextTick(() => {
    const content = viewport.value?.querySelector(`[data-page-index="${index}"] > *`) ?? null;
    playPageTurn(content, (turned === 'forward') === (props.direction === 'ltr') ? 'from-right' : 'from-left');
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
onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  clearTimeout(coverStatusTimer);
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
  for (let i = Math.max(0, props.index - 2); i <= Math.min(props.pages.length - 1, props.index + 2); i++) indices.add(i);
  if (displayedIndex.value >= 0 && displayedIndex.value < props.pages.length) indices.add(displayedIndex.value);
  return [...indices];
});
watch(windowIndices, (indices) => {
  for (const index of readyPages) if (!indices.includes(index)) readyPages.delete(index);
});
watch(() => props.index, (index) => {
  if (readyPages.has(index)) displayedIndex.value = index;
});
function pageReady(index: number): void {
  readyPages.add(index);
  if (props.index !== index) return;
  displayedIndex.value = index;
  void nextTick(scrollToPageStart);
}
const slots = useSlots();
const atEnd = ref(false);
const isLastPage = computed(() => props.index >= props.pages.length - 1);
const pageCount = computed(() => atEnd.value
  ? t('reader.seriesEnd.label')
  : `${props.pages.length ? props.index + 1 : 0} / ${props.pages.length}`);
watch(() => props.index, () => { atEnd.value = false; });
function turn(next: boolean): void {
  if (props.loading || props.error) return;
  if (atEnd.value) { if (!next) atEnd.value = false; return; }
  if (next) {
    if (!isLastPage.value) {
      requestedTurn = 'forward';
      emit('next');
    } else if (props.pages.length && slots.end) atEnd.value = true;
  } else if (props.index > 0) {
    requestedTurn = 'backward';
    emit('previous');
  }
}
defineExpose({ turn });
function turnByGesture(next: boolean): void {
  clearHint();
  chromeOpened.value = false;
  turn(next);
}
function visibleFraction(clientX: number, viewportElement: HTMLElement): number {
  const visual = window.visualViewport;
  if (visual && browserZoomed()) return (clientX - visual.offsetLeft) / visual.width;
  const bounds = viewportElement.getBoundingClientRect();
  return (clientX - bounds.left) / bounds.width;
}
function tapAt(clientX: number): void {
  if (!viewport.value) return;
  const x = visibleFraction(clientX, viewport.value);
  if (x >= 0.3 && x <= 0.7) {
    clearHint();
    chromeOpened.value = props.immersive && !chromeOpened.value;
  } else if (!browserZoomed()) {
    turnByGesture((x < 0.3) === (props.direction === 'rtl'));
  }
}
function onClick(event: MouseEvent): void {
  if (performance.now() < ignoreClickUntil || isReaderInteractiveTarget(event.target)) return;
  tapAt(event.clientX);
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
  if (!end || isReaderInteractiveTarget(event.target)) return;
  const dx = end.clientX - start.x;
  const dy = end.clientY - start.y;
  const gesture = classifyReaderGesture({ deltaX: dx, deltaY: dy, maxMovement: Math.max(start.maxMovement, Math.hypot(dx, dy)), durationMs: performance.now() - start.time });
  if (gesture === 'next' || gesture === 'previous') {
    if (!browserZoomed() && !pansHorizontally()) turnByGesture((gesture === 'next') === (props.direction === 'ltr'));
  } else if (gesture === 'tap') {
    tapAt(end.clientX);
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
.comic-chrome { display: contents; }
.comic-reader-immersive {
  position: relative;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
}
.comic-reader-immersive .comic-chrome {
  position: absolute;
  z-index: 40;
  left: max(10px, env(safe-area-inset-left));
  right: max(10px, env(safe-area-inset-right));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}
.comic-reader-immersive .comic-chrome-top { top: calc(8px + env(safe-area-inset-top)); }
.comic-reader-immersive .comic-chrome-bottom { bottom: calc(10px + env(safe-area-inset-bottom)); }
.comic-reader-immersive .comic-toolbar,
.comic-reader-immersive .comic-navigation {
  align-self: stretch;
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--comic-text) 18%, transparent);
  border-radius: 14px;
  background: color-mix(in srgb, var(--comic-bg) 94%, transparent);
  pointer-events: auto;
}
.comic-reader-immersive .comic-message {
  margin: 0;
  padding: 9px 13px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--comic-bg) 94%, transparent);
  font-size: 0.85rem;
  text-align: center;
}
.comic-help { min-width: 44px; }
.comic-live { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.comic-chrome-enter-active, .comic-chrome-leave-active { transition: opacity 140ms ease; }
.comic-chrome-enter-from, .comic-chrome-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .comic-chrome-enter-active, .comic-chrome-leave-active { transition: none; }
}
.comic-hint { display: block; text-align: center; font-size: 0.75rem; color: var(--comic-muted); margin-top: 4px; }
</style>
