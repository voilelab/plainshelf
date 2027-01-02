<template>
  <ReaderShell
    ref="shell"
    class="reading-surface epub-original"
    :data-reader-theme="theme"
    data-testid="epub-original"
    :book-id="bookId"
    :title="title"
    show-back-navigation
    :pinned="pinned"
    turns-at-sides
    :hint="hint"
    :hint-storage-key="CONTROLS_HINT_STORAGE_KEY"
    @back="goBack"
    @turn="turnToward"
  >
    <template #actions>
      <EpubOriginalActions
        :has-contents="toc.length > 0"
        :can-search="canTurn"
        :downloading="downloading"
        @open-contents="tocOpen = true"
        @open-search="searchOpen = true"
        @open-book-detail="openBookDetail"
        @download="downloadSource(bookId, sourceId)"
      />
    </template>

    <template #notice>
      <div class="epub-notices">
        <p>{{ t('reader.epubOriginal.notice') }}</p>
        <p v-if="actionError" role="alert">{{ actionError }}</p>
        <p v-if="sectionFailed" role="alert">{{ t('reader.epubOriginal.sectionFailed') }}</p>
      </div>
    </template>

    <template #bottombar>
      <div v-if="state === 'ready' || inputDelivered" class="reader-bottombar">
        <ReaderProgressBar
          v-if="state === 'ready'"
          :sections="progress.sections.value"
          :offset="progress.offset.value"
          :total="progress.total.value"
          :can-jump-back="progress.canJumpBack.value"
          :can-jump-forward="progress.canJumpForward.value"
          :status="progressStatus"
          @jump="jumpToOffset"
          @jump-back="progress.jumpBack"
          @jump-forward="progress.jumpForward"
        />
        <span v-if="!inputDelivered" class="epub-percent">{{ percentLabel }}</span>
        <nav
          v-else
          class="epub-navigation"
          :class="{ 'epub-navigation-rtl': rtl }"
          :aria-label="t('reader.epubOriginal.navigation')"
          :data-page-direction="direction"
        >
          <button class="button" type="button" :disabled="!canTurn" @click="turn('previous')">{{ t('common.prev') }}</button>
          <span class="epub-percent">{{ percentLabel }}</span>
          <button class="button" type="button" :disabled="!canTurn" @click="turn('next')">{{ t('common.next') }}</button>
        </nav>
      </div>
    </template>

    <div class="epub-stage">
      <div ref="page" class="epub-page" :class="{ 'epub-page-hidden': state !== 'ready' }" data-testid="epub-page" />
      <p v-if="state === 'loading'" class="epub-status" role="status">{{ t('reader.epubOriginal.loading') }}</p>
      <div v-else-if="state === 'failed'" class="epub-status" role="alert">
        <p>{{ error }}</p>
        <button class="button" type="button" @click="open">{{ t('common.retry') }}</button>
      </div>
    </div>

    <footer v-if="inputDelivered" class="reader-corner epub-corner">
      <span class="reader-corner-title">{{ toc[currentTocIndex]?.title }}</span>
      <span class="reader-corner-progress">{{ percentLabel }}</span>
    </footer>

    <template #footer>
      <ReaderSearchBar
        v-if="search.current.value !== null"
        :query="search.query.value"
        :current="search.current.value"
        :total="search.hits.value.length"
        @previous="search.select(search.current.value - 1)"
        @next="search.select(search.current.value + 1)"
        @show-results="searchOpen = true"
        @close="search.close"
      />
      <nav
        v-if="!inputDelivered"
        class="epub-navigation epub-navigation-fixed"
        :class="{ 'epub-navigation-rtl': rtl }"
        :aria-label="t('reader.epubOriginal.navigation')"
        :data-page-direction="direction"
      >
        <button class="button" type="button" :disabled="!canTurn" @click="turn('previous')">{{ t('common.prev') }}</button>
        <button class="button" type="button" :aria-expanded="shell?.controlsVisible" @click="shell?.toggleControls()">
          {{ t('reader.controls') }}
        </button>
        <button class="button" type="button" :disabled="!canTurn" @click="turn('next')">{{ t('common.next') }}</button>
      </nav>
    </template>
  </ReaderShell>

  <ChapterModal
    :open="tocOpen"
    :sections="tocSections"
    :current-section-index="currentTocIndex"
    :theme="theme"
    @close="tocOpen = false"
    @select-section="openTocEntry"
  />

  <ReaderSearchDialog
    v-model:query="search.query.value"
    :open="searchOpen"
    :theme="theme"
    :sections="searchSections"
    :hits="search.hits.value"
    :current="search.current.value"
    :searching="search.searching.value"
    @close="closeSearchDialog"
    @select="chooseSearchHit"
  />
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import ChapterModal from '@/features/reader/components/ChapterModal.vue';
import EpubOriginalActions from '@/features/reader/components/EpubOriginalActions.vue';
import ReaderProgressBar from '@/features/reader/components/ReaderProgressBar.vue';
import ReaderSearchBar from '@/features/reader/components/ReaderSearchBar.vue';
import ReaderSearchDialog from '@/features/reader/components/ReaderSearchDialog.vue';
import ReaderShell from '@/features/reader/components/ReaderShell.vue';
import { useEpubProgress } from '@/features/reader/composables/useEpubProgress';
import { useEpubSearch } from '@/features/reader/composables/useEpubSearch';
import { useMobileReaderPresentation } from '@/features/reader/composables/useReaderPresentation';
import { useReaderSettings } from '@/features/reader/composables/useReaderSettings';
import { openEpubViewer, type EpubTocEntry, type EpubViewer } from '@/features/reader/utils/epubViewer';
import { isFindShortcut, isJumpHistoryKey, screenPageKeyDirection } from '@/features/reader/utils/readerKeys';
import type { ScreenPageDirection } from '@/features/reader/utils/screenPage';
import { useBookActions } from '@/composables/useBookActions';
import { useScreenBackdrop } from '@/composables/useScreenBackdrop';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useSafeBackNavigation } from '@/composables/useSafeBackNavigation';
import { useI18n } from '@/i18n';
import { getBookshelfProvider } from '@/providers';
import { getEpubPosition, saveEpubPosition } from '@/storage/epubPositions';
import type { PageDirection } from '@/types/source';
import { connectionErrorKey } from '@/utils/connectionError';

const CONTROLS_HINT_STORAGE_KEY = 'reader-epub-controls-hint-seen';

const props = defineProps<{ bookId: string; sourceId: string }>();

const { t } = useI18n();
const router = useRouter();
const { theme } = useReaderSettings();
const { downloading, actionError, downloadSource } = useBookActions();
const { goBack } = useSafeBackNavigation(() => `/books/${props.bookId}`);

const page = ref<HTMLElement | null>(null);
const shell = ref<InstanceType<typeof ReaderShell> | null>(null);
const viewer = shallowRef<EpubViewer | null>(null);
const state = ref<'loading' | 'ready' | 'failed'>('loading');
const error = ref('');
const sectionFailed = ref(false);
const title = ref('');
const direction = ref<PageDirection>('ltr');
const rtl = computed(() => direction.value === 'rtl');
const inputDelivered = ref(true);
const canTurn = computed(() => state.value === 'ready');
const pinned = computed(() => state.value !== 'ready' || sectionFailed.value);
const isNarrow = useMobileReaderPresentation();
const hint = computed(() => {
  if (!inputDelivered.value) return '';
  return isNarrow.value ? t('reader.mobile.pagedGestureHint') : t('reader.pagedControlsHint');
});
const toc = shallowRef<EpubTocEntry[]>([]);
const tocOpen = ref(false);
const currentHref = ref('');
const tocSections = computed(() => toc.value.map((entry, index) => ({ index, title: entry.title })));
const currentTocIndex = computed(() =>
  toc.value.findIndex((entry) => entry.target.split('#')[0] === currentHref.value)
);
const progress = useEpubProgress();
const progressStatus = computed(() => {
  if (progress.percent.value !== null) return '';
  return t(progress.failed.value ? 'reader.epubOriginal.locationUnavailable' : 'reader.epubOriginal.locating');
});
const percentLabel = computed(() =>
  progress.percent.value === null ? '' : t('reader.progress', { percent: progress.percent.value })
);
const search = useEpubSearch({
  viewer,
  position: () => progress.position.value?.cfi,
  jumpTo: (cfi) => progress.jumpTo(cfi, 'search'),
  onClose: progress.endSearchJumps
});
const searchOpen = ref(false);
const searchSections = computed(() => [{ title: '' }, ...toc.value]);
let generation = 0;

useScreenBackdrop(() => (theme.value === 'dark' ? 'dark' : 'light'));

useDocumentTitle(() => [title.value, 'PlainShelf']);

function close(): void {
  generation += 1;
  searchOpen.value = false;
  progress.reset();
  viewer.value?.destroy();
  viewer.value = null;
  toc.value = [];
  page.value?.replaceChildren();
}

async function open(): Promise<void> {
  close();
  const current = generation;
  const { bookId, sourceId } = props;
  const isCurrent = () => current === generation;
  state.value = 'loading';
  sectionFailed.value = false;

  let data: ArrayBuffer;
  try {
    const provider = getBookshelfProvider();
    const [book, file] = await Promise.all([provider.getBook(bookId), provider.downloadSource(bookId, sourceId)]);
    data = await file.blob.arrayBuffer();
    if (!isCurrent()) return;
    title.value = book.title;
  } catch (err) {
    const key = connectionErrorKey(err);
    if (isCurrent()) fail(key ? t(key) : err instanceof Error ? err.message : t('bookDetail.errors.downloadFailed'));
    return;
  }

  try {
    const opened = await openEpubViewer(data, page.value!, getEpubPosition(bookId, sourceId), {
      onRelocated(position) {
        if (!isCurrent()) return;
        sectionFailed.value = false;
        currentHref.value = position.href;
        progress.relocated(position);
        search.arrived();
        saveEpubPosition(bookId, sourceId, position.cfi);
      },
      onLink() {
        if (isCurrent()) progress.followLink();
      },
      onDirection(next) {
        if (isCurrent()) direction.value = next;
      },
      onSectionError() {
        if (!isCurrent()) return;
        sectionFailed.value = true;
        progress.cancelJump();
      },
      onInputDelivery(delivered) {
        if (isCurrent()) inputDelivered.value = delivered;
      },
      onTap(point, clickCount, selecting) {
        shell.value?.tapPage(point, clickCount, selecting);
      },
      onSwipe(toward) {
        shell.value?.clearHint();
        turnToward(toward);
      },
      onKeydown
    });
    if (!isCurrent()) {
      opened.destroy();
      return;
    }
    viewer.value = opened;
    toc.value = opened.toc;
    await nextTick();
    if (!isCurrent()) return;
    if (!inputDelivered.value) opened.refit();
    state.value = 'ready';
    void progress.locate(opened, data, bookId, sourceId);
  } catch {
    if (isCurrent()) fail(t('reader.epubOriginal.unreadable'));
  }
}

function fail(message: string): void {
  close();
  error.value = message;
  state.value = 'failed';
}

function openTocEntry(index: number): void {
  tocOpen.value = false;
  void progress.jumpTo(toc.value[index].target);
}

function jumpToOffset(offset: number, byKeyboard: boolean): void {
  progress.jumpToOffset(offset, byKeyboard);
  if (!byKeyboard && document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function closeSearchDialog(): void {
  searchOpen.value = false;
  if (search.current.value === null) search.close();
}

function chooseSearchHit(index: number): void {
  searchOpen.value = false;
  shell.value?.closeControls();
  void search.select(index);
}

function openBookDetail(): void {
  void router.push(`/books/${props.bookId}`);
}

function turn(direction: ScreenPageDirection): void {
  if (!canTurn.value) return;
  progress.cancelJump();
  void (direction === 'next' ? viewer.value?.next() : viewer.value?.previous());
}

function turnToward(side: ScreenPageDirection): void {
  turn((side === 'next') === rtl.value ? 'previous' : 'next');
}

function onKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || tocOpen.value || searchOpen.value) return;
  if (isFindShortcut(event) && canTurn.value) {
    event.preventDefault();
    searchOpen.value = true;
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    if (shell.value?.closeControls()) return;
    if (search.current.value === null) goBack();
    else search.close();
    return;
  }
  if (isJumpHistoryKey(event)) {
    event.preventDefault();
    (event.key === 'ArrowLeft' ? progress.jumpBack : progress.jumpForward)();
    return;
  }
  const direction = screenPageKeyDirection(event, rtl.value);
  if (!direction) return;
  event.preventDefault();
  turn(direction);
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  void open();
});
watch(() => [props.bookId, props.sourceId], () => void open());
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  close();
});
</script>

<style scoped src="../styles/reader-layout.css"></style>
<style scoped>
.epub-original {
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
}

.epub-notices {
  min-width: 0;
  grid-column: 1 / -1;
  display: grid;
  gap: 4px;
  color: var(--reader-muted);
  font-size: 0.85rem;
  text-align: center;
}

.epub-notices p,
.epub-status p {
  margin: 0;
}

.epub-stage {
  position: relative;
  flex: 1;
  min-height: 0;
}

.epub-page {
  color-scheme: light;
  height: 100%;
  background: Canvas;
}

.epub-page-hidden {
  visibility: hidden;
}

.epub-corner {
  min-height: calc(1.4em + 12px);
}

.epub-status {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 12px;
  margin: 0;
  padding: 16px;
  text-align: center;
}

.epub-navigation {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.epub-percent {
  min-width: 4em;
  color: var(--reader-muted);
  font-size: 0.88rem;
  text-align: center;
}

.epub-navigation-rtl {
  flex-direction: row-reverse;
}

.epub-navigation .button {
  min-width: 96px;
  min-height: 44px;
}

.epub-navigation-fixed {
  padding: 8px 12px;
}
</style>
