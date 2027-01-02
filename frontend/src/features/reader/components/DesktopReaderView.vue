<template>
  <ReaderShell
    ref="shellRef"
    :class="{ 'reader-page--margin-backdrop': marginBackdrop }"
    :style="marginStyle"
    data-reader-variant="desktop"
    :book-id="bookId"
    :title="title || bookId"
    :show-back-navigation="showBackNavigation"
    :pinned="pinned"
    :turns-at-sides="paged"
    :hint="paged ? t('reader.pagedControlsHint') : t('reader.controlsHint')"
    :hint-storage-key="CONTROLS_HINT_STORAGE_KEY"
    @back="emit('back')"
    @turn="onTurn"
  >
    <template v-if="saveError" #warning>
      <p class="reader-save-warning" role="status">{{ t('reader.autosaveFailed') }}</p>
    </template>

    <template #actions>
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
    </template>

    <template v-if="!pinned && sections.length > 0" #bottombar>
      <div class="reader-bottombar">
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
    </template>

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

    <template v-if="$slots.search" #footer><slot name="search" /></template>
  </ReaderShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import ReaderActions from '@/features/reader/components/ReaderActions.vue';
import ReaderContent from '@/features/reader/components/ReaderContent.vue';
import ReaderProgressBar from '@/features/reader/components/ReaderProgressBar.vue';
import ReaderShell from '@/features/reader/components/ReaderShell.vue';
import { turnScreenPage, type ScreenPageDirection } from '@/features/reader/utils/screenPage';
import { revealSeriesEnd } from '@/features/reader/utils/seriesEnd';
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
const shellRef = ref<InstanceType<typeof ReaderShell> | null>(null);
const pinned = computed(() => props.loading || !!props.error);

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

function onTurn(side: ScreenPageDirection): void {
  if (contentRef.value) turnScreen(side);
}

function closeControls(): boolean {
  return shellRef.value?.closeControls() ?? false;
}

defineExpose({ turnScreen, closeControls });
</script>

<style scoped src="../styles/reader-layout.css"></style>
