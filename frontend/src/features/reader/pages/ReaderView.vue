<template>
  <ComicReaderView
    v-if="isPagedFormat(bookFormat)"
    ref="comicView"
    :key="`${id}:${currentSourceId}`"
    :book-id="id" :source-id="currentSourceId" :title="title"
    :pages="pages" :index="currentSectionIndex" :direction="pageDirection"
    :percent="progress?.percent ?? 0" :loading="loading" :error="error" :save-error="saveError"
    :show-back-navigation="showBackNavigation"
    :pdf-document="pdfDocument" :mobile="isMobileReader"
    :can-set-cover="writesEnabled && isPagedFormat(bookFormat)" :setting-cover="settingCover" :cover-status="coverStatus"
    @back="goBack" @open-book-detail="openBookDetail" @retry="loadBookAndApplySectionDeepLink"
    @previous="goPrevSection" @next="goNextSection" @select="goToSection" @reach="reachPage"
    @set-cover="setCurrentPageAsCover"
    :contents="bookFormat === 'pdf' ? pdfContentsState : undefined"
    :can-jump-back="canJumpBack" :can-jump-forward="canJumpForward"
    @open-contents="openChapterModal" @jump="jumpToSection" @slid="recordPageJump"
    @jump-back="jumpBack" @jump-forward="jumpForward"
  >
    <template v-if="bookFormat === 'pdf'" #error-actions>
      <button class="button" type="button" :disabled="downloading || !book" @click="book && downloadBook(book)">
        {{ t('reader.pdf.downloadOriginal') }}
      </button>
      <p v-if="downloadError" role="alert">{{ downloadError }}</p>
    </template>
    <template v-if="seriesEnd" #end>
      <SeriesEndCard
        :position="seriesEnd"
        :next-has-progress="nextHasProgress"
        @continue="continueSeries"
        @open-series="openSeries"
      />
    </template>
  </ComicReaderView>
  <FileOnlyReaderNotice
    v-else-if="isFileFormat(bookFormat)"
    :title="title"
    :loading="loading"
    :error="error"
    :show-book-detail="showBackNavigation"
    @open-book-detail="openBookDetail"
  />
  <DesktopReaderView
    v-else-if="!isMobileReader"
    ref="textView"
    class="reading-surface"
    :data-reader-theme="theme"
    :style="readerStyleVars"
    :book-id="id"
    :title="title"
    :book-format="bookFormat"
    :source-id="currentSourceId"
    :sections="sections"
    :current-section-index="currentSectionIndex"
    :current-section="currentSection"
    :progress-offset="currentOffset"
    :total-offset="totalOffset"
    :can-jump-back="canJumpBack"
    :can-jump-forward="canJumpForward"
    :progress-percent="progress?.percent ?? 0"
    :loading="loading"
    :error="error"
    :save-error="saveError"
    :show-back-navigation="showBackNavigation"
    :is-at-min-font-size="isAtMinFontSize"
    :is-at-max-font-size="isAtMaxFontSize"
    :has-next-book="!!nextBook"
    @retry="loadBookAndApplySectionDeepLink"
    @scroll="onScroll"
    @reader-ready="handleReaderReady"
    @back="goBack"
    @previous-section="goPrevSection"
    @previous-section-end="goPrevSectionEnd"
    @next-section="goNextSection"
    @next-book="continueSeries"
    @decrease-font-size="decreaseFontSize"
    @increase-font-size="increaseFontSize"
    @open-font-modal="openFontModal"
    @open-chapter-modal="openChapterModal"
    @open-search="openSearch"
    @jump="jumpToOffset"
    @jump-back="jumpBack"
    @jump-forward="jumpForward"
    @open-book-detail="openBookDetail"
  >
    <template v-if="searchHit !== null" #search>
      <ReaderSearchBar
        :query="searchQuery"
        :current="searchHit"
        :total="searchHits.length"
        @previous="selectSearchHit(searchHit - 1)"
        @next="selectSearchHit(searchHit + 1)"
        @show-results="openSearch"
        @close="closeSearch"
      />
    </template>
    <template v-if="seriesEnd" #end>
      <SeriesEndCard
        :position="seriesEnd"
        :next-has-progress="nextHasProgress"
        @continue="continueSeries"
        @open-series="openSeries"
      />
    </template>
  </DesktopReaderView>

  <MobileReaderView
    v-else
    ref="textView"
    class="reading-surface"
    :data-reader-theme="theme"
    :style="readerStyleVars"
    :book-id="id"
    :title="title"
    :book-format="bookFormat"
    :source-id="currentSourceId"
    :sections="sections"
    :current-section-index="currentSectionIndex"
    :current-section="currentSection"
    :progress-offset="currentOffset"
    :total-offset="totalOffset"
    :can-jump-back="canJumpBack"
    :can-jump-forward="canJumpForward"
    :progress-percent="progress?.percent ?? 0"
    :loading="loading"
    :error="error"
    :save-error="saveError"
    :show-back-navigation="showBackNavigation"
    :is-at-min-font-size="isAtMinFontSize"
    :is-at-max-font-size="isAtMaxFontSize"
    :search-hit="searchHit"
    @retry="loadBookAndApplySectionDeepLink"
    @scroll="onScroll"
    @reader-ready="handleReaderReady"
    @back="goBack"
    @previous-section="goPrevSection"
    @previous-section-end="goPrevSectionEnd"
    @next-section="goNextSection"
    @decrease-font-size="decreaseFontSize"
    @increase-font-size="increaseFontSize"
    @open-font-modal="openFontModal"
    @open-chapter-modal="openChapterModal"
    @open-search="openSearch"
    @jump="jumpToOffset"
    @jump-back="jumpBack"
    @jump-forward="jumpForward"
    @open-book-detail="openBookDetail"
  >
    <template v-if="searchHit !== null" #search>
      <ReaderSearchBar
        :query="searchQuery"
        :current="searchHit"
        :total="searchHits.length"
        @previous="selectSearchHit(searchHit - 1)"
        @next="selectSearchHit(searchHit + 1)"
        @show-results="openSearch"
        @close="closeSearch"
      />
    </template>
    <template v-if="seriesEnd" #end>
      <SeriesEndCard
        :position="seriesEnd"
        :next-has-progress="nextHasProgress"
        @continue="continueSeries"
        @open-series="openSeries"
      />
    </template>
  </MobileReaderView>

  <ChapterModal
    :open="isChapterModalOpen"
    :title="bookFormat === 'pdf' ? t('reader.pdf.contents') : undefined"
    :sections="bookFormat === 'pdf' ? pdfContents : sections"
    :current-section-index="bookFormat === 'pdf' ? currentPdfEntry : currentSectionIndex"
    :theme="theme"
    @close="closeChapterModal"
    @select-section="selectSectionFromChapterModal"
  />

  <ReaderSearchDialog
    v-model:query="searchQuery"
    :open="isSearchOpen"
    :theme="theme"
    :sections="sections"
    :hits="searchHits"
    :current="searchHit"
    :searching="searching"
    @close="closeSearchDialog"
    @select="chooseSearchHit"
  />

  <FontSelectionModal
    :open="isFontModalOpen"
    :font-family="fontFamily"
    :theme="theme"
    :offer-margin-backdrop="!isMobileReader && !isReaderRuntime()"
    @close="closeFontModal"
    @select="setFontFamily"
    @select-theme="setTheme"
  />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import ComicReaderView from '@/features/reader/components/ComicReaderView.vue';
import ChapterModal from '@/features/reader/components/ChapterModal.vue';
import DesktopReaderView from '@/features/reader/components/DesktopReaderView.vue';
import FileOnlyReaderNotice from '@/features/reader/components/FileOnlyReaderNotice.vue';
import FontSelectionModal from '@/features/reader/components/FontSelectionModal.vue';
import MobileReaderView from '@/features/reader/components/MobileReaderView.vue';
import ReaderSearchBar from '@/features/reader/components/ReaderSearchBar.vue';
import ReaderSearchDialog from '@/features/reader/components/ReaderSearchDialog.vue';
import SeriesEndCard from '@/features/reader/components/SeriesEndCard.vue';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useScreenBackdrop } from '@/composables/useScreenBackdrop';
import { setCoverFromPage } from '@/composables/setCoverFromPage';
import { setCoverFromPdfPage } from '@/composables/setCoverFromPdf';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useSafeBackNavigation } from '@/composables/useSafeBackNavigation';
import { useReader } from '@/features/reader/composables/useReader';
import { useMobileReaderPresentation } from '@/features/reader/composables/useReaderPresentation';
import {
  DEFAULT_READER_FONT_SIZE,
  getReaderFontFamily,
  MOBILE_DEFAULT_FONT_SIZE,
  useReaderSettings
} from '@/features/reader/composables/useReaderSettings';
import { readerTypographyStyle, useReaderTypography } from '@/features/reader/composables/useReaderTypography';
import { useBookSearch } from '@/features/reader/composables/useBookSearch';
import { useReaderBackButton } from '@/features/reader/composables/useReaderBackButton';
import { useReadingHeartbeat } from '@/features/reader/composables/useReadingHeartbeat';
import { useSeriesContinuation } from '@/features/reader/composables/useSeriesContinuation';
import { revealSeriesEnd } from '@/features/reader/utils/seriesEnd';
import { isJumpHistoryKey, screenPageKeyDirection } from '@/features/reader/utils/readerKeys';
import type { ScreenPageDirection } from '@/features/reader/utils/screenPage';
import { usePageTurnPreference } from '@/composables/usePageTurnPreference';
import { lastOutlineEntryAt } from '@/features/reader/utils/pdfOutline';
import { parseSectionQuery } from '@/features/reader/utils/sectionDeepLink';
import { useI18n } from '@/i18n';
import { isReaderRuntime } from '@/platform/runtime';
import { isFileFormat, isPagedFormat } from '@/types/source';
import { useBookActions } from '@/composables/useBookActions';

const route = useRoute();
const id = computed(() => String(route.params.id));
const router = useRouter();
const { goBack } = useSafeBackNavigation(() => `/books/${id.value}`);
const showBackNavigation = !isReaderRuntime();

function openBookDetail(): void {
  void router.push(`/books/${id.value}`);
}
const isMobileReader = useMobileReaderPresentation();
const {
  book,
  title,
  bookFormat,
  pages,
  pdfDocument,
  pdfOutline,
  pageDirection,
  currentSourceId,
  sections,
  currentSectionIndex,
  currentSection,
  currentOffset,
  totalOffset,
  canJumpBack,
  canJumpForward,
  progress,
  loading,
  error,
  saveError,
  readerRef,
  fetchReaderData,
  onScroll,
  goPrevSection,
  goNextSection,
  goPrevSectionEnd,
  goToSection,
  reachPage,
  jumpToOffset,
  jumpToSection,
  recordPageJump,
  jumpToSearchHit,
  endSearchJumps,
  jumpBack,
  jumpForward,
  syncCurrentScroll,
  markFinished,
  flushReadingProgress,
  startProgressAutosave,
  stopProgressAutosave
} = useReader(() => id.value);

const { position: seriesPosition, nextBook, nextHasProgress } = useSeriesContinuation(() => book.value);
const isLastSection = computed(() => sections.value.length > 0 && currentSectionIndex.value >= sections.value.length - 1);
const seriesEnd = computed(() => (isLastSection.value || isPagedFormat(bookFormat.value) ? seriesPosition.value : null));
const { downloading, actionError: downloadError, downloadBook } = useBookActions();
const comicView = ref<InstanceType<typeof ComicReaderView> | null>(null);
const textView = ref<{
  turnScreen: (direction: ScreenPageDirection) => void;
  closeControls?: () => boolean;
} | null>(null);
const { readingMode } = usePageTurnPreference();

async function continueSeries(): Promise<void> {
  const next = nextBook.value;
  if (!next) return;
  await markFinished();
  await router.replace({ name: 'reader', params: { id: next.id } });
}

function openSeries(): void {
  const name = seriesPosition.value?.name;
  if (name) void router.push({ name: 'series-detail', params: { name } });
}

const isChapterModalOpen = ref(false);
const isFontModalOpen = ref(false);
const isSearchOpen = ref(false);
const defaultFontSize = computed(() =>
  isMobileReader.value ? MOBILE_DEFAULT_FONT_SIZE : DEFAULT_READER_FONT_SIZE
);
const {
  fontSize,
  fontFamily,
  theme,
  isAtMinFontSize,
  isAtMaxFontSize,
  increaseFontSize,
  decreaseFontSize,
  setFontFamily,
  setTheme
} = useReaderSettings(defaultFontSize);
useScreenBackdrop(() => {
  if (isPagedFormat(bookFormat.value)) return 'dark';
  return theme.value === 'dark' && !isFileFormat(bookFormat.value) ? 'dark' : 'light';
});
const { typography } = useReaderTypography();
const { t } = useI18n();
const readingHeartbeat = useReadingHeartbeat(() => id.value);
const { writesEnabled } = useWriteAccess();
const settingCover = ref(false);
const coverStatus = ref('');

async function setCurrentPageAsCover(index: number): Promise<void> {
  const page = pages.value[index];
  if (!page || page.missing || settingCover.value) return;
  settingCover.value = true;
  coverStatus.value = '';
  try {
    if (pdfDocument.value) {
      await setCoverFromPdfPage(id.value, pdfDocument.value, index);
    } else {
      await setCoverFromPage(id.value, currentSourceId.value, page.name);
    }
    coverStatus.value = t('reader.comic.coverSet', { page: index + 1 });
  } catch (err) {
    coverStatus.value = err instanceof Error
      ? t('bookDetail.cover.uploadFailedWithReason', { reason: err.message })
      : t('bookDetail.cover.uploadFailed');
  } finally {
    settingCover.value = false;
  }
}

const pdfEntries = computed(() => Array.isArray(pdfOutline.value) ? pdfOutline.value : []);
const pdfContentsState = computed(() => typeof pdfOutline.value === 'string'
  ? pdfOutline.value
  : pdfOutline.value.length ? 'ready' : 'none');
const pdfContents = computed(() => pdfEntries.value.map(({ title: entryTitle, depth, page }, index) => ({
  index,
  title: entryTitle || t('reader.pdf.untitledEntry'),
  label: page === null ? t('reader.pdf.entryUnavailable') : t('reader.comic.page', { page: page + 1 }),
  depth,
  disabled: page === null
})));
const currentPdfEntry = computed(() => lastOutlineEntryAt(pdfEntries.value, currentSectionIndex.value));

const readerStyleVars = computed(() => ({
  '--reader-font-size': `${fontSize.value}px`,
  '--reader-font-family': getReaderFontFamily(fontFamily.value),
  ...readerTypographyStyle(typography.value)
}));

watch(typography, () => void syncCurrentScroll());

useDocumentTitle(() => [t('reader.title'), title.value, t('app.name')]);

function handleReaderReady(element: HTMLDivElement | null): void {
  readerRef.value = element;
  if (element) {
    void syncCurrentScroll();
  }
}

function openFontModal(): void {
  isFontModalOpen.value = true;
}

function closeFontModal(): void {
  isFontModalOpen.value = false;
}

function openChapterModal(): void {
  isChapterModalOpen.value = true;
}

function closeChapterModal(): void {
  isChapterModalOpen.value = false;
}

const {
  query: searchQuery,
  hits: searchHits,
  current: searchHit,
  searching,
  select: selectSearchHit,
  close: closeSearch
} = useBookSearch({
  bookID: () => id.value,
  sections,
  bookFormat,
  readerRef,
  paged: () => readingMode.value === 'pages',
  jumpToHit: jumpToSearchHit,
  onClose: endSearchJumps
});
const canSearch = computed(() => !isPagedFormat(bookFormat.value) && !isFileFormat(bookFormat.value) && sections.value.length > 0);

function openSearch(): void {
  if (canSearch.value) isSearchOpen.value = true;
}

function closeSearchDialog(): void {
  isSearchOpen.value = false;
  if (searchHit.value === null) closeSearch();
}

function chooseSearchHit(index: number): void {
  isSearchOpen.value = false;
  textView.value?.closeControls?.();
  selectSearchHit(index);
}

function isFindShortcut(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'f';
}

function closeSearchHit(): boolean {
  if (searchHit.value === null) return false;
  closeSearch();
  return true;
}

useReaderBackButton({
  dialogOpen: () => isChapterModalOpen.value || isFontModalOpen.value || isSearchOpen.value,
  closeSearchHit,
  leave: goBack,
  confirmMessage: () => t('reader.mobile.backAgainToLeave')
});

function isTextEntryFocused(): boolean {
  const activeElement = document.activeElement;
  return (
    activeElement instanceof HTMLInputElement ||
    activeElement instanceof HTMLTextAreaElement ||
    activeElement instanceof HTMLSelectElement ||
    activeElement?.getAttribute?.('contenteditable') === 'true'
  );
}

function onDocumentKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || isChapterModalOpen.value || isFontModalOpen.value || isSearchOpen.value) return;
  if (canSearch.value && isFindShortcut(event)) {
    event.preventDefault();
    openSearch();
    return;
  }
  const paged = isPagedFormat(bookFormat.value);
  if (isTextEntryFocused() && !(paged && (event.key === 'Escape' || isJumpHistoryKey(event)))) return;
  if (event.key === 'Escape') {
    if (textView.value?.closeControls?.() || comicView.value?.closeControls()) {
      event.preventDefault();
      return;
    }
    if (searchHit.value !== null) {
      event.preventDefault();
      closeSearch();
      return;
    }
    if (!showBackNavigation) {
      return;
    }
    event.preventDefault();
    goBack();
    return;
  }
  if (sections.value.length > 0 && isJumpHistoryKey(event)) {
    event.preventDefault();
    void (event.key === 'ArrowLeft' ? jumpBack() : jumpForward());
    return;
  }
  if (paged) {
    const direction = event.key === 'ArrowUp' || event.key === 'ArrowDown'
      ? null
      : screenPageKeyDirection(event, pageDirection.value === 'rtl');
    if (!direction || !comicView.value) return;
    const next = direction === 'next';
    const arrow = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    if (arrow) comicView.value.turn(next);
    if (arrow || comicView.value.turnScreen(next)) event.preventDefault();
    return;
  }
  if (readingMode.value === 'pages') {
    const direction = screenPageKeyDirection(event);
    if (!direction) return;
    event.preventDefault();
    textView.value?.turnScreen(direction);
    return;
  }
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
    return;
  }

  // macOS WKWebView/AppKit beeps on unhandled arrow keys, including chapter boundaries (d0c64e0c).
  event.preventDefault();

  if (event.key === 'ArrowLeft') {
    if (currentSectionIndex.value > 0) void goPrevSection();
  } else if (currentSectionIndex.value < sections.value.length - 1) {
    void goNextSection();
  } else {
    revealSeriesEnd(readerRef.value);
  }
}

async function loadBookAndApplySectionDeepLink(): Promise<void> {
  const requestedBookID = id.value;
  const requestedSection = parseSectionQuery(route.query.section);
  await fetchReaderData();

  if (requestedSection === null || id.value !== requestedBookID) {
    return;
  }

  await goToSection(requestedSection);
}

async function selectSectionFromChapterModal(index: number): Promise<void> {
  if (bookFormat.value === 'pdf') {
    const page = pdfEntries.value[index]?.page ?? null;
    if (page !== null) comicView.value?.jumpTo(page);
  } else {
    await jumpToSection(index);
  }
  isChapterModalOpen.value = false;
}

onMounted(() => {
  document.addEventListener('keydown', onDocumentKeydown);
  readingHeartbeat.start();
  startProgressAutosave();
});

onBeforeRouteLeave(async () => {
  await flushReadingProgress();
});

watch(id, () => {
  isSearchOpen.value = false;
  void loadBookAndApplySectionDeepLink();
}, { immediate: true });

watch([isChapterModalOpen, isFontModalOpen, isSearchOpen], (open) => {
  document.body.style.overflow = open.some(Boolean) ? 'hidden' : '';
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onDocumentKeydown);
  document.body.style.overflow = '';
  readingHeartbeat.stop();
  void stopProgressAutosave();
});
</script>
