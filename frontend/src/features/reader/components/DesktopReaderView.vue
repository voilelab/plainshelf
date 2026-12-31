<template>
  <section
    class="reader-page"
    :class="{ 'reader-page--margin-backdrop': marginBackdrop }"
    :style="marginStyle"
    data-reader-variant="desktop"
  >
    <p v-if="saveError" class="reader-save-warning" role="status">{{ t('reader.autosaveFailed') }}</p>

    <div class="reader-stage">
      <button
        ref="toggleRef"
        class="button reader-toggle"
        type="button"
        :aria-expanded="controlsVisible"
        :aria-controls="controlsId"
        @click="toggleControls"
      >
        {{ t('reader.controls') }}
      </button>

      <Transition name="reader-chrome">
        <div v-show="controlsVisible" :id="controlsId" ref="controlsRef" class="reader-chrome">
          <header class="reader-topbar">
            <button v-if="showBackNavigation" class="button reader-back" type="button" @click="emit('back')">
              {{ t('common.back') }}
            </button>
            <span v-else aria-hidden="true"></span>
            <h2 class="reader-title">{{ title || bookId }}</h2>
            <ReaderActions
              :is-at-min-font-size="isAtMinFontSize"
              :is-at-max-font-size="isAtMaxFontSize"
              :has-sections="sections.length > 0"
              :show-book-detail="showBackNavigation"
              @decrease-font-size="emit('decreaseFontSize')"
              @increase-font-size="emit('increaseFontSize')"
              @open-font-modal="emit('openFontModal')"
              @open-chapter-modal="emit('openChapterModal')"
              @open-search="emit('openSearch')"
              @open-book-detail="emit('openBookDetail')"
            />
          </header>

          <div v-if="!pinned && sections.length > 0" class="reader-bottombar">
            <ReaderProgressBar
              v-if="totalOffset > 0"
              :sections="sections"
              :offset="progressOffset"
              :total="totalOffset"
              :can-jump-back="canJumpBack"
              :can-jump-forward="canJumpForward"
              @jump="(offset, byKeyboard) => emit('jump', offset, byKeyboard)"
              @jump-back="emit('jumpBack')"
              @jump-forward="emit('jumpForward')"
            />
            <nav class="reader-nav" :aria-label="t('reader.chapterNavigation')">
              <button
                class="button reader-nav-button"
                type="button"
                :disabled="currentSectionIndex <= 0"
                @click="emit('previousSection')"
              >
                {{ t('reader.previousChapter') }}
              </button>
              <div class="reader-nav-center">
                <strong>{{ t('reader.chapterPosition', { current: currentSectionIndex + 1, total: sections.length }) }}</strong>
                <span class="reader-nav-title">{{ currentSection?.title }}</span>
              </div>
              <button
                v-if="hasNextBook && currentSectionIndex >= sections.length - 1"
                class="button reader-nav-button"
                type="button"
                @click="emit('nextBook')"
              >
                {{ t('reader.nextBook') }}
              </button>
              <button
                v-else
                class="button reader-nav-button"
                type="button"
                :disabled="currentSectionIndex >= sections.length - 1"
                @click="emit('nextSection')"
              >
                {{ t('reader.nextChapter') }}
              </button>
            </nav>
          </div>
        </div>
      </Transition>

      <main ref="pageRef" class="reader-main" @click="onPageClick">
        <div v-if="loading" class="loading reader-status">{{ t('reader.loadingContent') }}</div>
        <div v-else-if="error" class="error reader-status reader-error" role="alert">
          <p>{{ error }}</p>
          <button class="button" type="button" @click="emit('retry')">{{ t('common.retry') }}</button>
        </div>

        <article v-else class="reader-document">
          <ReaderContent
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
          <footer class="reader-corner">
            <span class="reader-corner-title">{{ currentSection?.title }}</span>
            <span class="reader-corner-progress">{{ t('reader.progress', { percent: progressPercent }) }}</span>
          </footer>
        </article>
      </main>

      <Transition name="reader-chrome">
        <p v-if="showGestureHint" class="reader-hint" role="status">
          {{ paged ? t('reader.pagedControlsHint') : t('reader.controlsHint') }}
        </p>
      </Transition>
    </div>

    <slot name="search" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import ReaderActions from '@/features/reader/components/ReaderActions.vue';
import ReaderContent from '@/features/reader/components/ReaderContent.vue';
import ReaderProgressBar from '@/features/reader/components/ReaderProgressBar.vue';
import { readerTapZone, isReaderInteractiveTarget } from '@/features/reader/utils/mobileReaderGestures';
import { turnScreenPage, type ScreenPageDirection } from '@/features/reader/utils/screenPage';
import { revealSeriesEnd } from '@/features/reader/utils/seriesEnd';
import { useGestureHint } from '@/features/reader/composables/useGestureHint';
import { useMarginBackdrop } from '@/features/reader/composables/useMarginBackdrop';
import { usePageTurnPreference } from '@/composables/usePageTurnPreference';
import type { ReaderSection } from '@/types/book';
import { useI18n } from '@/i18n';

const CONTROLS_HINT_STORAGE_KEY = 'reader-desktop-controls-hint-seen';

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
  hasNextBook?: boolean;
}>();

const emit = defineEmits<{
  retry: [];
  back: [];
  scroll: [];
  readerReady: [element: HTMLDivElement | null];
  previousSection: [];
  previousSectionEnd: [];
  nextSection: [];
  nextBook: [];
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

const { t } = useI18n();
const { readingMode } = usePageTurnPreference();
const paged = computed(() => readingMode.value === 'pages');
const { enabled: marginBackdrop, marginStyle } = useMarginBackdrop();
const contentRef = ref<HTMLDivElement | null>(null);
const pageRef = ref<HTMLElement | null>(null);
const controlsRef = ref<HTMLElement | null>(null);
const toggleRef = ref<HTMLButtonElement | null>(null);
const controlsId = useId();
const controlsOpen = ref(false);
const pinned = computed(() => props.loading || !!props.error);
const controlsVisible = computed(() => pinned.value || controlsOpen.value);
const { showGestureHint, clearHint, showHintOnce } = useGestureHint(CONTROLS_HINT_STORAGE_KEY);
let lastClickToggled = false;

function controlsHoldFocus(): boolean {
  return !!controlsRef.value?.contains(document.activeElement);
}

function toggleControls(): void {
  if (pinned.value) return;
  clearHint();
  controlsOpen.value = !controlsOpen.value;
}

function closeControls(): boolean {
  if (pinned.value || !controlsOpen.value) return false;
  if (controlsHoldFocus()) toggleRef.value?.focus();
  controlsOpen.value = false;
  return true;
}

watch(() => props.bookId, () => {
  controlsOpen.value = false;
});

watch(pinned, (isPinned) => {
  if (isPinned) return;
  if (controlsHoldFocus()) controlsOpen.value = true;
  showHintOnce();
}, { immediate: true });

function onReaderReady(element: HTMLDivElement | null): void {
  contentRef.value = element;
  emit('readerReady', element);
}

function turnScreen(direction: ScreenPageDirection): void {
  if (contentRef.value && turnScreenPage(contentRef.value, direction)) return;
  if (direction === 'previous') {
    if (props.currentSectionIndex > 0) emit('previousSectionEnd');
  } else if (props.currentSectionIndex < props.sections.length - 1) {
    emit('nextSection');
  } else {
    revealSeriesEnd(contentRef.value);
  }
}

function onPageClick(event: MouseEvent): void {
  const previousClickToggled = lastClickToggled;
  lastClickToggled = false;
  if (!contentRef.value || !pageRef.value || event.button !== 0 || isReaderInteractiveTarget(event.target)) return;
  if (window.getSelection()?.isCollapsed === false) {
    const selectedByDoubleClick = event.detail === 2 && previousClickToggled;
    if (selectedByDoubleClick) toggleControls();
    return;
  }
  const zone = readerTapZone(event, pageRef.value.getBoundingClientRect());
  if (zone === 'center') {
    if (event.target instanceof HTMLImageElement) return;
    toggleControls();
    lastClickToggled = true;
  } else if (paged.value && zone !== 'none') {
    clearHint();
    turnScreen(zone);
  }
}

defineExpose({ turnScreen, closeControls });
</script>

<style scoped src="../styles/reader-layout.css"></style>
