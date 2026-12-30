<template>
  <section
    ref="pageRef"
    class="mobile-reader-page"
    :class="{ 'mobile-reader-page--searching': typeof searchHit === 'number' }"
    data-reader-variant="mobile"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
    @touchstart.passive="onTouchStart"
    @touchmove.passive="onTouchMove"
    @touchend.passive="onTouchEnd"
    @touchcancel="resetPointer"
  >
    <main class="mobile-reader-main">
      <div v-if="loading" class="loading mobile-reader-status">{{ t('reader.loadingContent') }}</div>
      <div v-else-if="error" class="error mobile-reader-status mobile-reader-error" role="alert">
        <p>{{ error }}</p>
        <button class="button" type="button" @click="emit('retry')">{{ t('common.retry') }}</button>
      </div>

      <article v-else ref="documentRef" class="mobile-reader-document">
        <p v-if="saveError" class="mobile-reader-warning" role="status">
          {{ t('reader.autosaveFailed') }}
        </p>
        <ReaderContent
          class="mobile-reader-content"
          :book-id="bookId"
          :source-id="sourceId"
          :book-format="bookFormat"
          :section="currentSection"
          :paged="paged"
          @scroll="emit('scroll')"
          @ready="onReaderReady"
        >
          <template v-if="$slots.end" #end><slot name="end" /></template>
        </ReaderContent>
      </article>
    </main>

    <slot name="search" />

    <Transition name="reader-chrome">
      <header v-if="chromeVisible" class="mobile-reader-topbar">
        <button
          v-if="showBackNavigation"
          class="mobile-reader-back"
          type="button"
          @click="emit('back')"
        >
          {{ t('common.back') }}
        </button>
        <span v-else aria-hidden="true"></span>
        <div class="mobile-reader-chapter">
          <strong>{{ currentSection?.title || title || bookId }}</strong>
          <span>{{ t('reader.chapterPosition', { current: currentSectionIndex + 1, total: sections.length }) }}</span>
        </div>
        <div class="mobile-reader-meta">
          <span class="mobile-reader-progress">{{ progressPercent }}%</span>
          <button
            class="mobile-reader-search"
            type="button"
            :aria-label="t('reader.search.open')"
            :disabled="sections.length === 0"
            @click="emit('openSearch')"
          >
            <Icon name="search" />
          </button>
        </div>
      </header>
    </Transition>

    <Transition name="reader-chrome">
      <ReaderProgressBar
        v-if="chromeVisible && !loading && !error && totalOffset > 0"
        class="mobile-reader-seek"
        :sections="sections"
        :offset="progressOffset"
        :total="totalOffset"
        :can-jump-back="canJumpBack"
        :can-jump-forward="canJumpForward"
        @jump="(offset, byKeyboard) => emit('jump', offset, byKeyboard)"
        @jump-back="emit('jumpBack')"
        @jump-forward="emit('jumpForward')"
      />
    </Transition>

    <Transition name="reader-chrome">
      <div
        v-if="chromeVisible"
        class="mobile-reader-toolbar"
        role="toolbar"
        :aria-label="t('reader.actionsLabel')"
      >
        <button
          class="button mobile-reader-tool mobile-reader-font-tool"
          type="button"
          :aria-label="t('reader.decreaseFontSize')"
          :disabled="isAtMinFontSize"
          @click="emit('decreaseFontSize')"
        >
          A−
        </button>
        <button
          class="button mobile-reader-tool mobile-reader-font-tool"
          type="button"
          :aria-label="t('reader.increaseFontSize')"
          :disabled="isAtMaxFontSize"
          @click="emit('increaseFontSize')"
        >
          A+
        </button>
        <button
          class="button mobile-reader-tool mobile-reader-font-tool"
          type="button"
          :aria-label="t('reader.chooseFont')"
          @click="emit('openFontModal')"
        >
          Aa
        </button>
        <button
          class="button mobile-reader-tool"
          type="button"
          :aria-label="t('reader.showChapters')"
          :disabled="sections.length === 0"
          @click="emit('openChapterModal')"
        >
          <Icon name="menu" />
        </button>
        <button
          v-if="showBackNavigation"
          class="button mobile-reader-tool"
          type="button"
          :aria-label="t('reader.showBookDetail')"
          @click="emit('openBookDetail')"
        >
          <Icon name="info" />
        </button>
        <button
          class="button mobile-reader-tool mobile-reader-help-tool"
          type="button"
          :aria-label="t('reader.mobile.showGestureHint')"
          @click="showHint"
        >
          ?
        </button>
      </div>
    </Transition>

    <Transition name="reader-message">
      <p
        v-if="showGestureHint"
        class="mobile-reader-hint"
        :class="{ 'mobile-reader-hint-above-chrome': chromeVisible }"
        role="status"
      >
        {{ paged ? t('reader.mobile.pagedGestureHint') : t('reader.mobile.gestureHint') }}
      </p>
    </Transition>
    <p class="mobile-reader-live" aria-live="polite">{{ boundaryMessage }}</p>
    <Transition name="reader-message">
      <p v-if="boundaryMessage" class="mobile-reader-boundary" aria-hidden="true">{{ boundaryMessage }}</p>
    </Transition>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import Icon from '@/components/Icon.vue';
import ReaderContent from '@/features/reader/components/ReaderContent.vue';
import ReaderProgressBar from '@/features/reader/components/ReaderProgressBar.vue';
import {
  classifyReaderGesture,
  isReaderInteractiveTarget,
  readerTapZone
} from '@/features/reader/utils/mobileReaderGestures';
import { playPageTurn, type PageTurnEntry } from '@/features/reader/utils/pageTurn';
import { turnScreenPage, type ScreenPageDirection } from '@/features/reader/utils/screenPage';
import { revealSeriesEnd } from '@/features/reader/utils/seriesEnd';
import { useGestureHint } from '@/features/reader/composables/useGestureHint';
import { usePageTurnPreference } from '@/composables/usePageTurnPreference';
import type { ReaderSection } from '@/types/book';
import { useI18n } from '@/i18n';

const GESTURE_HINT_STORAGE_KEY = 'reader-mobile-gesture-hint-seen';
const BOUNDARY_MESSAGE_DURATION_MS = 1_500;

const props = defineProps<{
  bookId: string;
  title: string;
  bookFormat: string;
  sourceId: string;
  sections: ReaderSection[];
  currentSectionIndex: number;
  currentSection: ReaderSection | null;
  progressPercent: number;
  progressOffset: number;
  totalOffset: number;
  canJumpBack: boolean;
  canJumpForward: boolean;
  loading: boolean;
  error: string;
  saveError: string;
  showBackNavigation: boolean;
  isAtMinFontSize: boolean;
  isAtMaxFontSize: boolean;
  searchHit?: number | null;
}>();

const emit = defineEmits<{
  retry: [];
  back: [];
  scroll: [];
  readerReady: [element: HTMLDivElement | null];
  previousSection: [];
  previousSectionEnd: [];
  nextSection: [];
  decreaseFontSize: [];
  increaseFontSize: [];
  openFontModal: [];
  openChapterModal: [];
  openSearch: [];
  jump: [offset: number, byKeyboard: boolean];
  jumpBack: [];
  jumpForward: [];
  openBookDetail: [];
}>();

interface ActivePointer {
  id: number;
  startX: number;
  startY: number;
  startTime: number;
  maxMovement: number;
  cancelled: boolean;
}

const { t } = useI18n();
const pageRef = ref<HTMLElement | null>(null);
const documentRef = ref<HTMLElement | null>(null);
const contentRef = ref<HTMLDivElement | null>(null);
const { animatePageTurns, readingMode } = usePageTurnPreference();
const paged = computed(() => readingMode.value === 'pages');
const chromeVisible = ref(false);
const { showGestureHint, showHint, clearHint, showHintOnce } = useGestureHint(GESTURE_HINT_STORAGE_KEY);
const boundaryMessage = ref('');
let activePointer: ActivePointer | null = null;
let boundaryTimer: ReturnType<typeof setTimeout> | undefined;

function showBoundary(message: string): void {
  boundaryMessage.value = message;
  if (boundaryTimer !== undefined) {
    clearTimeout(boundaryTimer);
  }
  boundaryTimer = setTimeout(() => {
    boundaryMessage.value = '';
    boundaryTimer = undefined;
  }, BOUNDARY_MESSAGE_DURATION_MS);
}

function turnPage(entry: PageTurnEntry): void {
  if (animatePageTurns.value) playPageTurn(documentRef.value, entry);
}

function onReaderReady(element: HTMLDivElement | null): void {
  contentRef.value = element;
  emit('readerReady', element);
}

function changeSection(direction: ScreenPageDirection, toEnd: boolean): void {
  if (direction === 'next') {
    if (props.currentSectionIndex >= props.sections.length - 1) {
      if (!revealSeriesEnd(pageRef.value)) showBoundary(t('reader.mobile.lastSection'));
    } else {
      emit('nextSection');
      turnPage('from-right');
    }
    return;
  }
  if (props.currentSectionIndex <= 0) {
    showBoundary(t('reader.mobile.firstSection'));
  } else {
    if (toEnd) emit('previousSectionEnd');
    else emit('previousSection');
    turnPage('from-left');
  }
}

function turnScreen(direction: ScreenPageDirection): void {
  if (contentRef.value && turnScreenPage(contentRef.value, direction)) {
    turnPage(direction === 'next' ? 'from-right' : 'from-left');
    return;
  }
  changeSection(direction, true);
}

function onPointerDown(event: PointerEvent): void {
  // Android WebView dispatches pointer and touch events for the same physical touch (2714484e).
  if (event.pointerType === 'touch') {
    return;
  }
  if (!event.isPrimary) {
    if (activePointer) activePointer.cancelled = true;
    return;
  }
  if ((event.pointerType === 'mouse' && event.button !== 0) || isReaderInteractiveTarget(event.target)) {
    return;
  }

  activePointer = {
    id: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startTime: performance.now(),
    maxMovement: 0,
    cancelled: false
  };
}

function onPointerMove(event: PointerEvent): void {
  if (event.pointerType === 'touch') return;
  if (!activePointer || event.pointerId !== activePointer.id) return;
  const distance = Math.hypot(event.clientX - activePointer.startX, event.clientY - activePointer.startY);
  activePointer.maxMovement = Math.max(activePointer.maxMovement, distance);
}

function resetPointer(): void {
  activePointer = null;
}

function onPointerUp(event: PointerEvent): void {
  if (event.pointerType === 'touch') return;
  const pointer = activePointer;
  resetPointer();
  if (!pointer || pointer.id !== event.pointerId || pointer.cancelled) return;

  finishGesture(pointer, event.clientX, event.clientY);
}

function onPointerCancel(event: PointerEvent): void {
  if (event.pointerType === 'touch') return;
  resetPointer();
}

function findTouch(touches: TouchList, identifier: number): Touch | undefined {
  for (let index = 0; index < touches.length; index += 1) {
    const touch = touches.item(index);
    if (touch?.identifier === identifier) return touch;
  }
  return undefined;
}

function onTouchStart(event: TouchEvent): void {
  if (event.touches.length !== 1 || isReaderInteractiveTarget(event.target)) {
    resetPointer();
    return;
  }

  const touch = event.touches.item(0);
  if (!touch) return;
  activePointer = {
    id: touch.identifier,
    startX: touch.clientX,
    startY: touch.clientY,
    startTime: performance.now(),
    maxMovement: 0,
    cancelled: false
  };
}

function onTouchMove(event: TouchEvent): void {
  if (!activePointer) return;
  if (event.touches.length !== 1) {
    activePointer.cancelled = true;
    return;
  }

  const touch = findTouch(event.touches, activePointer.id);
  if (!touch) {
    activePointer.cancelled = true;
    return;
  }
  const distance = Math.hypot(touch.clientX - activePointer.startX, touch.clientY - activePointer.startY);
  activePointer.maxMovement = Math.max(activePointer.maxMovement, distance);
}

function onTouchEnd(event: TouchEvent): void {
  const pointer = activePointer;
  resetPointer();
  if (!pointer || pointer.cancelled || event.touches.length > 0) return;

  const touch = findTouch(event.changedTouches, pointer.id);
  if (!touch) return;
  finishGesture(pointer, touch.clientX, touch.clientY);
}

function finishGesture(pointer: ActivePointer, clientX: number, clientY: number): void {
  if (window.getSelection()?.isCollapsed === false) return;

  const deltaX = clientX - pointer.startX;
  const deltaY = clientY - pointer.startY;
  const gesture = classifyReaderGesture({
    deltaX,
    deltaY,
    maxMovement: Math.max(pointer.maxMovement, Math.hypot(deltaX, deltaY)),
    durationMs: performance.now() - pointer.startTime
  });

  if (gesture === 'next' || gesture === 'previous') {
    clearHint();
    if (paged.value) turnScreen(gesture);
    else changeSection(gesture, false);
    return;
  }

  if (gesture !== 'tap' || !pageRef.value) return;
  const zone = readerTapZone({ clientX, clientY }, pageRef.value.getBoundingClientRect());
  if (zone === 'center') {
    clearHint();
    chromeVisible.value = !chromeVisible.value;
  } else if (paged.value && zone !== 'none') {
    clearHint();
    turnScreen(zone);
  }
}

defineExpose({ turnScreen });

onMounted(showHintOnce);

watch(() => props.searchHit, (hit) => {
  if (typeof hit === 'number') chromeVisible.value = false;
});

watch(() => props.bookId, () => {
  chromeVisible.value = false;
  boundaryMessage.value = '';
  resetPointer();
});

onBeforeUnmount(() => {
  if (boundaryTimer !== undefined) clearTimeout(boundaryTimer);
});
</script>

<style scoped>
.mobile-reader-page {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--reader-page);
  color: var(--reader-ink);
  touch-action: pan-y pinch-zoom;
}

.mobile-reader-page--searching {
  --reader-find-height: 58px;
}

.mobile-reader-main,
.mobile-reader-document {
  width: 100%;
  height: 100%;
  min-height: 0;
}

.mobile-reader-page {
  display: flex;
  flex-direction: column;
}

.mobile-reader-main,
.mobile-reader-document {
  display: flex;
  flex-direction: column;
}

.mobile-reader-page .mobile-reader-content {
  flex: 1;
  min-height: 0;
  padding:
    max(24px, env(safe-area-inset-top))
    max(calc(20px * var(--reader-page-margin-scale, 1)), env(safe-area-inset-right))
    max(28px, env(safe-area-inset-bottom))
    max(calc(20px * var(--reader-page-margin-scale, 1)), env(safe-area-inset-left));
  scrollbar-gutter: auto;
  overscroll-behavior-y: contain;
  touch-action: pan-y pinch-zoom;
}

.mobile-reader-page .mobile-reader-content.reader-content--paged {
  border-top: max(24px, env(safe-area-inset-top)) solid transparent;
  border-bottom: max(28px, env(safe-area-inset-bottom)) solid transparent;
  padding-top: 0;
  padding-bottom: 0;
  touch-action: pinch-zoom;
}

.mobile-reader-page :deep(.reader-md-code) {
  touch-action: pan-x pan-y pinch-zoom;
}

.mobile-reader-status {
  margin: auto;
  max-width: min(84vw, 560px);
}

.mobile-reader-error {
  display: grid;
  gap: 10px;
}

.mobile-reader-error p {
  margin: 0;
}

.mobile-reader-error .button {
  justify-self: start;
}

.mobile-reader-warning {
  position: absolute;
  z-index: 20;
  top: max(12px, env(safe-area-inset-top));
  left: 16px;
  right: 16px;
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgb(var(--reader-notice-rgb) / 0.94);
  color: var(--reader-notice-text);
  font-size: 0.88rem;
}

.mobile-reader-topbar,
.mobile-reader-seek,
.mobile-reader-toolbar {
  position: absolute;
  z-index: 40;
  border: 1px solid rgb(var(--reader-line-rgb) / 0.18);
  background: rgb(var(--reader-chrome-rgb) / 0.96);
  box-shadow: 0 10px 28px rgb(var(--reader-shadow-rgb) / 0.18);
  backdrop-filter: blur(12px);
}

.mobile-reader-topbar {
  top: calc(8px + env(safe-area-inset-top));
  left: max(10px, env(safe-area-inset-left));
  right: max(10px, env(safe-area-inset-right));
  min-height: 52px;
  display: grid;
  grid-template-columns: minmax(72px, 1fr) minmax(0, 2fr) minmax(44px, 1fr);
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 14px;
}

.mobile-reader-back {
  appearance: none;
  border: 0;
  background: none;
  padding: 0;
  color: var(--reader-ink-soft);
  cursor: pointer;
  font: inherit;
  font-size: 0.86rem;
  text-decoration: none;
}

.mobile-reader-chapter {
  min-width: 0;
  display: grid;
  justify-items: center;
  gap: 2px;
  text-align: center;
}

.mobile-reader-chapter strong {
  max-width: 100%;
  overflow: hidden;
  color: var(--reader-heading);
  font-size: 0.92rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-reader-chapter span,
.mobile-reader-progress {
  color: var(--reader-muted);
  font-size: 0.76rem;
}

.mobile-reader-meta {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
}

.mobile-reader-search {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-right: -8px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--reader-ink-soft);
  cursor: pointer;
}

.mobile-reader-search:disabled {
  opacity: 0.4;
}

.mobile-reader-search svg {
  width: 20px;
  height: 20px;
}

.mobile-reader-toolbar {
  left: max(10px, env(safe-area-inset-left));
  right: max(10px, env(safe-area-inset-right));
  bottom: calc(10px + var(--reader-find-height, 0px) + env(safe-area-inset-bottom));
  display: flex;
  align-items: center;
  justify-content: space-evenly;
  gap: 4px;
  padding: 8px;
  border-radius: 14px;
}

.mobile-reader-seek {
  left: max(10px, env(safe-area-inset-left));
  right: max(10px, env(safe-area-inset-right));
  bottom: calc(80px + var(--reader-find-height, 0px) + env(safe-area-inset-bottom));
  padding: 6px 8px;
  border-radius: 14px;
}

.mobile-reader-seek :deep(.reader-seek-button),
.mobile-reader-seek :deep(.reader-seek-bar) {
  height: 44px;
  min-height: 44px;
}

.mobile-reader-tool {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  height: 44px;
  min-height: 44px;
  padding: 0;
  border-radius: 10px;
  align-items: center;
  justify-content: center;
  color: var(--reader-ink-soft);
}

.mobile-reader-tool:disabled {
  opacity: 0.48;
}

.mobile-reader-font-tool {
  font-size: 0.92rem;
  font-weight: 650;
}

.mobile-reader-help-tool {
  font-size: 1.05rem;
  font-weight: 650;
}

.mobile-reader-tool svg {
  width: 20px;
  height: 20px;
}

.mobile-reader-hint,
.mobile-reader-boundary {
  position: absolute;
  z-index: 50;
  left: 50%;
  max-width: calc(100% - 36px);
  margin: 0;
  padding: 9px 13px;
  border-radius: 999px;
  background: rgb(var(--reader-ink-rgb) / 0.88);
  color: var(--reader-on-ink);
  font-size: 0.84rem;
  text-align: center;
  transform: translateX(-50%);
  pointer-events: none;
}

.mobile-reader-hint {
  bottom: calc(28px + env(safe-area-inset-bottom));
}

/* The toolbar and progress bar occupy the bottom 138px once the chrome is up; a hint recalled
   from it would otherwise land underneath its own button. */
.mobile-reader-hint-above-chrome {
  bottom: calc(148px + var(--reader-find-height, 0px) + env(safe-area-inset-bottom));
}

.mobile-reader-boundary {
  top: 50%;
  transform: translate(-50%, -50%);
}

.mobile-reader-live {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
}

.reader-chrome-enter-active,
.reader-chrome-leave-active,
.reader-message-enter-active,
.reader-message-leave-active {
  transition:
    opacity var(--motion-medium) var(--ease-standard),
    transform var(--motion-medium) var(--ease-standard);
}

.reader-chrome-enter-from,
.reader-chrome-leave-to,
.reader-message-enter-from,
.reader-message-leave-to {
  opacity: 0;
}
</style>
