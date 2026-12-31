<template>
  <section class="epub-original" data-testid="epub-original">
    <header class="epub-toolbar">
      <button class="button" type="button" @click="goBack">{{ t('common.back') }}</button>
      <strong class="epub-title">{{ title }}</strong>
      <button v-if="toc.length" class="button" type="button" @click="tocOpen = true">
        {{ t('reader.epubOriginal.contents') }}
      </button>
      <button class="button" type="button" :disabled="downloading" @click="downloadSource(bookId, sourceId)">
        {{ downloading ? t('fileDownload.busy') : t('reader.epubOriginal.download') }}
      </button>
      <p class="epub-notice">{{ t('reader.epubOriginal.notice') }}</p>
      <p v-if="actionError" class="epub-notice" role="alert">{{ actionError }}</p>
      <p v-if="sectionFailed" class="epub-notice" role="alert">{{ t('reader.epubOriginal.sectionFailed') }}</p>
    </header>

    <div class="epub-stage">
      <div ref="page" class="epub-page" :class="{ 'epub-page-hidden': state !== 'ready' }" data-testid="epub-page" />
      <p v-if="state === 'loading'" class="epub-status" role="status">{{ t('reader.epubOriginal.loading') }}</p>
      <div v-else-if="state === 'failed'" class="epub-status" role="alert">
        <p>{{ error }}</p>
        <button class="button" type="button" @click="open">{{ t('common.retry') }}</button>
      </div>
    </div>

    <footer class="epub-navigation" :class="{ 'epub-navigation-rtl': direction === 'rtl' }" :data-page-direction="direction">
      <button class="button" type="button" :disabled="state !== 'ready'" @click="viewer?.previous()">{{ t('common.prev') }}</button>
      <button class="button" type="button" :disabled="state !== 'ready'" @click="viewer?.next()">{{ t('common.next') }}</button>
    </footer>

    <ChapterModal
      :open="tocOpen"
      :sections="tocSections"
      :current-section-index="currentTocIndex"
      :theme="theme"
      @close="tocOpen = false"
      @select-section="openTocEntry"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import ChapterModal from '@/features/reader/components/ChapterModal.vue';
import { useReaderSettings } from '@/features/reader/composables/useReaderSettings';
import { openEpubViewer, type EpubTocEntry, type EpubViewer } from '@/features/reader/utils/epubViewer';
import { useBookActions } from '@/composables/useBookActions';
import { useScreenBackdrop } from '@/composables/useScreenBackdrop';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useSafeBackNavigation } from '@/composables/useSafeBackNavigation';
import { useI18n } from '@/i18n';
import { getBookshelfProvider } from '@/providers';
import { getEpubPosition, saveEpubPosition } from '@/storage/epubPositions';
import type { PageDirection } from '@/types/source';
import { connectionErrorKey } from '@/utils/connectionError';

const props = defineProps<{ bookId: string; sourceId: string }>();

const { t } = useI18n();
const { theme } = useReaderSettings();
const { downloading, actionError, downloadSource } = useBookActions();
const { goBack } = useSafeBackNavigation(() => `/books/${props.bookId}`);

const page = ref<HTMLElement | null>(null);
const viewer = shallowRef<EpubViewer | null>(null);
const state = ref<'loading' | 'ready' | 'failed'>('loading');
const error = ref('');
const sectionFailed = ref(false);
const title = ref('');
const direction = ref<PageDirection>('ltr');
const toc = shallowRef<EpubTocEntry[]>([]);
const tocOpen = ref(false);
const currentHref = ref('');
const tocSections = computed(() => toc.value.map((entry, index) => ({ index, title: entry.title })));
const currentTocIndex = computed(() =>
  toc.value.findIndex((entry) => entry.target.split('#')[0] === currentHref.value)
);
let generation = 0;

useScreenBackdrop(() => 'dark');

useDocumentTitle(() => [title.value, 'PlainShelf']);

function close(): void {
  generation += 1;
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
      onRelocated({ cfi, href }) {
        if (!isCurrent()) return;
        sectionFailed.value = false;
        currentHref.value = href;
        saveEpubPosition(bookId, sourceId, cfi);
      },
      onDirection(next) {
        if (isCurrent()) direction.value = next;
      },
      onSectionError() {
        if (isCurrent()) sectionFailed.value = true;
      },
      onKeydown
    });
    if (!isCurrent()) {
      opened.destroy();
      return;
    }
    viewer.value = opened;
    toc.value = opened.toc;
    state.value = 'ready';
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
  void viewer.value?.goTo(toc.value[index].target);
}

function onKeydown(event: KeyboardEvent): void {
  if (tocOpen.value || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const rtl = direction.value === 'rtl';
  if (event.key === 'PageDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) void viewer.value?.next();
  else if (event.key === 'PageUp' || event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) void viewer.value?.previous();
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

<style scoped>
.epub-original {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--comic-bg);
  color: var(--comic-text);
}

.epub-toolbar,
.epub-navigation {
  display: flex;
  align-items: center;
  gap: 8px 12px;
  padding: 8px max(12px, env(safe-area-inset-right)) 8px max(12px, env(safe-area-inset-left));
}

.epub-toolbar {
  flex-wrap: wrap;
  padding-top: max(8px, env(safe-area-inset-top));
}

.epub-title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.epub-notice {
  flex-basis: 100%;
  margin: 0;
  font-size: 0.85rem;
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

.epub-status p {
  margin: 0;
}

.epub-navigation {
  justify-content: center;
  padding-bottom: max(8px, env(safe-area-inset-bottom));
}

.epub-navigation-rtl {
  flex-direction: row-reverse;
}

.epub-navigation .button {
  min-width: 96px;
  min-height: 44px;
}
</style>
