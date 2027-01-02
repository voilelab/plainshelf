<template>
  <section class="comic-reader" data-reader-variant="comic" :data-page-direction="direction">
    <button
      ref="toggle"
      class="button comic-toggle"
      type="button"
      :aria-expanded="chromeVisible"
      :aria-controls="`${chromeId}-top ${chromeId}-bottom`"
      @click="toggleControls"
    >{{ t('reader.controls') }}</button>
    <div :id="`${chromeId}-top`" ref="topChrome" class="comic-chrome comic-chrome-top">
      <Transition name="comic-chrome">
        <header v-show="chromeVisible" class="comic-toolbar">
          <button v-if="showBackNavigation" class="button comic-back" type="button" @click="emit('back')">{{ t('common.back') }}</button>
          <button v-if="showBackNavigation" class="button" type="button" @click="emit('openBookDetail')">{{ t('reader.showBookDetail') }}</button>
          <strong>{{ title }}</strong>
          <span class="comic-count">{{ pageCount }}</span>
          <button v-if="mobile" class="button comic-help" type="button" :aria-label="t('reader.mobile.showGestureHint')" @click="showHint">?</button>
          <button
            v-if="contents"
            class="button comic-contents"
            type="button"
            :disabled="contents !== 'ready'"
            :title="contentsHint"
            @click="emit('openContents')"
          >{{ contentsLabel }}</button>
          <div class="comic-size" role="group" :aria-label="t('reader.comic.pageSize')">
            <select v-if="!strip" class="input comic-fit" :value="fit" :aria-label="t('reader.comic.pageSize')" @change="setFit(($event.target as HTMLSelectElement).value)">
              <option v-for="option in fitOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
            <button class="button" type="button" :disabled="zoom <= COMIC_ZOOM_MIN" :aria-label="t('reader.comic.zoomOut')" @click="zoomOut">−</button>
            <button class="button comic-zoom" type="button" :aria-label="t('reader.comic.resetZoom', { zoom })" @click="resetZoom">{{ zoom }}%</button>
            <button class="button" type="button" :disabled="zoom >= COMIC_ZOOM_MAX" :aria-label="t('reader.comic.zoomIn')" @click="zoomIn">+</button>
          </div>
          <div v-if="wideWindow && !strip" class="comic-spread-options">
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
      </Transition>
      <p v-if="saveError" class="comic-message" role="status">{{ t('reader.autosaveFailed') }}</p>
      <p v-if="coverStatus && !coverStatusExpired" class="comic-message comic-cover-status" role="status">{{ coverStatus }}</p>
    </div>
    <p class="comic-live" aria-live="polite">{{ pageCount }}</p>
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
      :class="{ 'comic-viewport-spread': !atEnd && displayed.length === 2, 'comic-viewport-strip': strip && pages.length }"
      @click="onClick"
      @touchstart.passive="onTouchStart"
      @touchmove.passive="onTouchMove"
      @touchend.passive="onTouchEnd"
      @touchcancel="onTouchCancel"
    >
      <p v-if="!pages.length" class="comic-status">{{ t('reader.comic.empty') }}</p>
      <ComicStrip
        v-else-if="strip"
        ref="stripView"
        :book-id="bookId"
        :source-id="sourceId"
        :title="title"
        :pages="pages"
        :index="index"
        :zoom="zoom"
        @reach="emit('reach', $event)"
      >
        <template v-if="$slots.end" #end><slot name="end" /></template>
      </ComicStrip>
      <div v-if="atEnd" class="comic-end"><slot name="end" /></div>
      <template v-for="pageIndex in strip ? [] : windowIndices" :key="`${pageIndex}:${pages[pageIndex].name}`">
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
    <div :id="`${chromeId}-bottom`" ref="bottomChrome" class="comic-chrome comic-chrome-bottom">
      <Transition name="comic-chrome">
        <p v-if="showGestureHint" class="comic-message comic-gesture-hint" role="status">{{ t(gestureHintKey) }}</p>
      </Transition>
      <Transition name="comic-chrome">
        <footer v-show="chromeVisible" class="comic-navigation">
          <div class="comic-buttons" :class="{ 'comic-buttons-rtl': direction === 'rtl' }">
            <button class="button" type="button" :disabled="loading || !!error || !pages.length || (!strip && firstShown <= 0 && !atEnd)" @click="turn(false)">{{ t('common.prev') }}</button>
            <div class="comic-seek">
              <button class="button comic-jump" type="button" :disabled="!canJumpBack" :aria-label="t('reader.seek.back')" :title="t('reader.seek.back')" @click="emit('jumpBack')"><Icon name="jump-back" /></button>
              <label class="comic-progress">
                <span>{{ t('reader.progress', { percent }) }}</span>
                <input
                  type="range" min="0" :max="Math.max(0, pages.length - 1)" :value="index"
                  :disabled="loading || !!error || pages.length < 2" :dir="direction === 'rtl' ? 'rtl' : 'ltr'" :aria-label="t('reader.comic.choosePage')"
                  @pointerdown="beginSlide(true)"
                  @keydown="beginSlide(false)"
                  @input="slideTo(Number(($event.target as HTMLInputElement).value))"
                  @change="endSlide(Number(($event.target as HTMLInputElement).value))"
                />
              </label>
              <button class="button comic-jump" type="button" :disabled="!canJumpForward" :aria-label="t('reader.seek.forward')" :title="t('reader.seek.forward')" @click="emit('jumpForward')"><Icon name="jump-forward" /></button>
            </div>
            <button class="button" type="button" :disabled="loading || !!error || !pages.length || (!strip && isLastPage && (atEnd || !$slots.end))" @click="turn(true)">{{ t('common.next') }}</button>
          </div>
          <span class="comic-hint">{{ t(hintKey) }}</span>
        </footer>
      </Transition>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useSlots, watch } from 'vue';
import Icon from '@/components/Icon.vue';
import ComicPageImage from './ComicPageImage.vue';
import ComicStrip from './ComicStrip.vue';
import PdfPageCanvas from './PdfPageCanvas.vue';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PageDirection, SourcePage } from '@/types/source';
import { useComicPageSize } from '@/features/reader/composables/useComicPageSize';
import { useComicSpread } from '@/features/reader/composables/useComicSpread';
import { comicSpread } from '@/features/reader/utils/comicSpread';
import { useGestureHint } from '@/features/reader/composables/useGestureHint';
import { COMIC_ZOOM_MAX, COMIC_ZOOM_MIN } from '@/features/reader/utils/comicPageSize';
import { playPageTurn } from '@/features/reader/utils/pageTurn';
import { usePageTurnPreference } from '@/composables/usePageTurnPreference';
import { browserZoomed, classifyReaderGesture, isReaderInteractiveTarget, readerTapZone, type ReaderTapPoint } from '@/features/reader/utils/mobileReaderGestures';
import { useI18n } from '@/i18n';

const GESTURE_HINT_STORAGE_KEY = 'reader-comic-gesture-hint-seen';
const STRIP_GESTURE_HINT_STORAGE_KEY = 'reader-comic-strip-gesture-hint-seen';
const DESKTOP_HINT_STORAGE_KEY = 'reader-comic-controls-hint-seen';
const DESKTOP_STRIP_HINT_STORAGE_KEY = 'reader-comic-strip-controls-hint-seen';
const COVER_STATUS_DURATION_MS = 4_000;
const SCREEN_STEP = 0.9;

const props = defineProps<{
  bookId: string; sourceId: string; title: string; pages: SourcePage[]; index: number;
  direction: PageDirection; percent: number; loading: boolean; error: string; saveError: string;
  showBackNavigation: boolean; canSetCover?: boolean; settingCover?: boolean; coverStatus?: string;
  pdfDocument?: PDFDocumentProxy | null; mobile?: boolean;
  contents?: 'loading' | 'ready' | 'none' | 'unreadable'; canJumpBack?: boolean; canJumpForward?: boolean;
}>();
const emit = defineEmits<{
  back: []; openBookDetail: []; openContents: []; retry: []; previous: []; next: [];
  select: [index: number]; reach: [index: number]; 'set-cover': [index: number];
  jump: [index: number]; slid: [from: number, to: number, byKeyboard: boolean]; jumpBack: []; jumpForward: [];
}>();
const { t } = useI18n();
const contentsLabel = computed(() => props.contents === 'none' ? t('reader.pdf.noContents')
  : props.contents === 'unreadable' ? t('reader.pdf.contentsUnreadable') : t('reader.pdf.contents'));
const contentsHint = computed(() => props.contents === 'none' ? t('reader.pdf.noContentsHint') : undefined);
const strip = computed(() => props.direction === 'ttb');
const stripView = ref<InstanceType<typeof ComicStrip> | null>(null);
const hintKey = computed(() => ({
  ltr: 'reader.comic.hintLtr', rtl: 'reader.comic.hintRtl', ttb: 'reader.comic.hintTtb'
} as const)[props.direction]);
const viewport = ref<HTMLElement | null>(null);
const viewportSize = ref({ width: 0, height: 0 });
const wideWindow = ref(false);
const { twoPages, firstPageAlone, toggleTwoPages, toggleFirstPageAlone } = useComicSpread();
const pairsPages = computed(() => twoPages.value && wideWindow.value && !strip.value);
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
const { showGestureHint, showHint, clearHint, showHintOnce } = useGestureHint(
  props.mobile
    ? (strip.value ? STRIP_GESTURE_HINT_STORAGE_KEY : GESTURE_HINT_STORAGE_KEY)
    : (strip.value ? DESKTOP_STRIP_HINT_STORAGE_KEY : DESKTOP_HINT_STORAGE_KEY)
);
const gestureHintKey = computed(() => props.mobile
  ? (strip.value ? 'reader.mobile.stripGestureHint' : 'reader.mobile.pagedGestureHint')
  : (strip.value ? 'reader.controlsHint' : 'reader.pagedControlsHint'));
const chromeId = useId();
const toggle = ref<HTMLButtonElement | null>(null);
const topChrome = ref<HTMLElement | null>(null);
const bottomChrome = ref<HTMLElement | null>(null);
const chromeOpened = ref(false);
const hasReadablePage = computed(() => !props.loading && !props.error && props.pages.length > 0);
const chromeVisible = computed(() => !hasReadablePage.value || chromeOpened.value);
function controlsHoldFocus(): boolean {
  const focused = document.activeElement;
  return !!topChrome.value?.contains(focused) || !!bottomChrome.value?.contains(focused);
}
function toggleControls(): void {
  if (!hasReadablePage.value) return;
  clearHint();
  chromeOpened.value = !chromeOpened.value;
}
function closeControls(): boolean {
  if (!hasReadablePage.value || !chromeOpened.value) return false;
  if (controlsHoldFocus()) toggle.value?.focus();
  chromeOpened.value = false;
  return true;
}
watch(hasReadablePage, (reading) => {
  if (!reading) return;
  if (controlsHoldFocus()) chromeOpened.value = true;
  showHintOnce();
}, { immediate: true });
const coverStatusExpired = ref(false);
let coverStatusTimer: ReturnType<typeof setTimeout> | undefined;
watch(() => props.coverStatus, () => {
  clearTimeout(coverStatusTimer);
  coverStatusExpired.value = false;
  if (props.coverStatus) {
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
  clearTimeout(coverStatusTimer);
  resizeObserver?.disconnect();
});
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
  if (strip.value || !displayed.value.length || isSpreadReady()) showSpread();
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
const pageCount = computed(() => atEnd.value
  ? t('reader.seriesEnd.label')
  : `${pageRange.value} / ${props.pages.length}`);
watch(() => props.index, () => { atEnd.value = false; });
function turn(next: boolean): void {
  if (props.loading || props.error) return;
  if (strip.value) { stripView.value?.turn(next); return; }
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
function jumpTo(index: number): void {
  const shown = !atEnd.value && spread.value.includes(index);
  atEnd.value = false;
  if (shown) emit('select', index);
  else emit('jump', index);
}
let slidingByPointer = false;
let slideStart: number | null = null;
function beginSlide(byPointer: boolean): void {
  slidingByPointer = byPointer;
  slideStart = null;
}
function slideTo(index: number): void {
  slideStart ??= props.index;
  emit('select', index);
}
function endSlide(index: number): void {
  const from = slideStart;
  slideStart = null;
  if (from === null || (slidingByPointer && spreadOf(from).includes(index))) return;
  emit('slid', from, index, !slidingByPointer);
}
function turnScreen(next: boolean): boolean {
  if (strip.value) {
    if (document.activeElement?.closest('.comic-strip')) return false;
    turn(next);
    return true;
  }
  const element = viewport.value;
  const remaining = !element ? 0
    : next ? element.scrollHeight - element.clientHeight - element.scrollTop : element.scrollTop;
  if (element && remaining > 1) element.scrollTop += (next ? 1 : -1) * element.clientHeight * SCREEN_STEP;
  else turn(next);
  return true;
}
defineExpose({ turn, turnScreen, jumpTo, closeControls });
function turnByGesture(next: boolean): void {
  if (props.mobile) hideControls();
  else clearHint();
  turn(next);
}
function visibleBounds(viewportElement: HTMLElement) {
  const visual = window.visualViewport;
  return visual && browserZoomed()
    ? { left: visual.offsetLeft, top: visual.offsetTop, width: visual.width, height: visual.height }
    : viewportElement.getBoundingClientRect();
}
function tapAt(point: ReaderTapPoint): void {
  if (!viewport.value) return;
  const zone = readerTapZone(point, visibleBounds(viewport.value));
  if (strip.value || zone === 'center') toggleControls();
  else if (zone !== 'none' && !browserZoomed()) turnByGesture((zone === 'previous') === (props.direction === 'rtl'));
}
function onClick(event: MouseEvent): void {
  if (performance.now() < ignoreClickUntil || isReaderInteractiveTarget(event.target)) return;
  tapAt(event);
}
let touch: { id: number; x: number; y: number; time: number; maxMovement: number } | null = null;
let ignoreClickUntil = 0;
function cancelTouch(): void { touch = null; }
function hideControls(): void {
  clearHint();
  chromeOpened.value = false;
}
function onTouchCancel(): void {
  cancelTouch();
  if (strip.value) hideControls();
}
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
  if (strip.value && gesture !== 'tap') {
    hideControls();
  } else if (gesture === 'next' || gesture === 'previous') {
    if (!browserZoomed() && !pansHorizontally()) turnByGesture((gesture === 'next') === (props.direction === 'ltr'));
  } else if (gesture === 'tap') {
    tapAt(end);
  }
}
</script>

<style scoped>
.comic-reader {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  background: var(--comic-bg);
  color: var(--comic-text);
}
.comic-toggle {
  position: absolute;
  z-index: 50;
  top: 76px;
  left: 50%;
  transform: translateX(-50%);
}
.comic-toggle:not(:focus-visible) {
  width: 1px;
  height: 1px;
  min-height: 0;
  padding: 0;
  border: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.comic-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.comic-toolbar strong { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.comic-count { white-space: nowrap; }
.comic-viewport { flex: 1; min-height: 0; display: grid; overflow: auto; overscroll-behavior: contain; touch-action: pan-x pan-y pinch-zoom; }
.comic-viewport-strip { display: block; overflow: hidden; }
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
.comic-seek { display: flex; flex: 1; align-items: center; gap: 12px; max-width: 712px; }
.comic-jump { display: grid; place-items: center; width: 44px; padding: 0; }
.comic-jump svg { width: 18px; height: 18px; }
.comic-progress { flex: 1; text-align: center; font-size: 0.8rem; }
.comic-progress input { display: block; width: 100%; }
.comic-chrome {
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
.comic-chrome-top { top: calc(8px + env(safe-area-inset-top)); }
.comic-chrome-bottom { bottom: calc(10px + env(safe-area-inset-bottom)); }
.comic-toolbar,
.comic-navigation {
  box-sizing: border-box;
  width: 100%;
  max-width: 1200px;
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--comic-text) 18%, transparent);
  border-radius: 14px;
  background: color-mix(in srgb, var(--comic-bg) 94%, transparent);
  pointer-events: auto;
}
.comic-message {
  margin: 0;
  padding: 9px 13px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--comic-bg) 94%, transparent);
  font-size: 0.85rem;
  text-align: center;
}
.comic-navigation { max-width: 960px; }
.comic-help { min-width: 44px; }
.comic-live { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.comic-chrome-enter-active, .comic-chrome-leave-active { transition: opacity var(--motion-medium) var(--ease-standard); }
.comic-chrome-enter-from, .comic-chrome-leave-to { opacity: 0; }
.comic-hint { display: block; text-align: center; font-size: 0.75rem; color: var(--comic-muted); margin-top: 4px; }
@media (max-width: 520px) {
  .comic-back { order: -2; }
  .comic-toolbar strong { flex: 1 1 40%; order: -1; }
  .comic-count { order: -1; }
  .comic-size { order: 1; }
  .comic-buttons { flex-wrap: wrap; justify-content: space-between; }
  .comic-seek { order: -1; flex: 1 0 100%; }
}
</style>
