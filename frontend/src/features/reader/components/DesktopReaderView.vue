<template>
  <section class="reader-page" data-reader-variant="desktop">
    <div class="reader-shell">
      <header class="reader-toolbar">
        <button
          v-if="showBackNavigation"
          class="reader-back"
          type="button"
          @click="emit('back')"
        >
          {{ t('common.back') }}
        </button>
        <span v-else aria-hidden="true"></span>
        <div class="reader-title">
          <span class="reader-kicker">{{ t('reader.title') }}</span>
          <h2>{{ title || bookId }}</h2>
        </div>
        <div class="reader-header-meta">
          <span class="reader-progress">{{ t('reader.progress', { percent: progressPercent }) }}</span>
        </div>
      </header>

      <div class="reader-layout">
        <ReaderSideActions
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

        <main class="reader-main">
          <div v-if="loading" class="loading reader-status">{{ t('reader.loadingContent') }}</div>
          <div v-else-if="error" class="error reader-status reader-error" role="alert">
            <p>{{ error }}</p>
            <button class="button" type="button" @click="emit('retry')">{{ t('common.retry') }}</button>
          </div>

          <article v-else class="reader-document" @click="onDocumentClick">
            <div v-if="sections.length > 0" class="reader-nav">
              <button
                class="button reader-nav-button"
                type="button"
                :disabled="currentSectionIndex <= 0"
                @click="emit('previousSection')"
              >
                {{ t('common.prev') }}
              </button>
              <div class="reader-nav-center">
                <strong>{{ currentSectionIndex + 1 }} / {{ sections.length }}</strong>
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
                {{ t('common.next') }}
              </button>
            </div>

            <ReaderProgressBar
              v-if="totalOffset > 0"
              class="reader-seek-row"
              :sections="sections"
              :offset="progressOffset"
              :total="totalOffset"
              :can-jump-back="canJumpBack"
              :can-jump-forward="canJumpForward"
              @jump="(offset, byKeyboard) => emit('jump', offset, byKeyboard)"
              @jump-back="emit('jumpBack')"
              @jump-forward="emit('jumpForward')"
            />

            <slot name="search" />

            <p v-if="saveError" class="reader-split-warning" role="status">
              {{ t('reader.autosaveFailed') }}
            </p>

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
          </article>
        </main>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import ReaderContent from '@/features/reader/components/ReaderContent.vue';
import ReaderProgressBar from '@/features/reader/components/ReaderProgressBar.vue';
import ReaderSideActions from '@/features/reader/components/ReaderSideActions.vue';
import { readerTapZone, isReaderInteractiveTarget } from '@/features/reader/utils/mobileReaderGestures';
import { turnScreenPage, type ScreenPageDirection } from '@/features/reader/utils/screenPage';
import { revealSeriesEnd } from '@/features/reader/utils/seriesEnd';
import { usePageTurnPreference } from '@/composables/usePageTurnPreference';
import type { ReaderSection } from '@/types/book';
import { useI18n } from '@/i18n';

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
const contentRef = ref<HTMLDivElement | null>(null);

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

function containsPoint(bounds: DOMRect, point: MouseEvent): boolean {
  return point.clientX >= bounds.left && point.clientX <= bounds.right
    && point.clientY >= bounds.top && point.clientY <= bounds.bottom;
}

function onDocumentClick(event: MouseEvent): void {
  const el = contentRef.value;
  if (!paged.value || !el || event.button !== 0 || isReaderInteractiveTarget(event.target)) return;
  if (window.getSelection()?.isCollapsed === false) return;
  const bounds = el.getBoundingClientRect();
  if (!containsPoint(bounds, event)) return;
  const zone = readerTapZone(event, bounds);
  if (zone === 'previous' || zone === 'next') turnScreen(zone);
}

defineExpose({ turnScreen });
</script>

<style scoped src="../styles/reader-layout.css"></style>
<style scoped src="../styles/reader-content.css"></style>
