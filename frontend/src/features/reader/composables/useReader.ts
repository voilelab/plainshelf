import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { stageDesktopReadingProgress } from '@/api/desktop';
import { getBookshelfProvider } from '@/providers';
import { useReadingProgressAutosave } from '@/features/reader/composables/useReadingProgressAutosave';
import { resolveReadingFormat } from '@/utils/bookFormat';
import { isFileFormat, isPagedFormat, isReadableFormat, originalFileName, type PageDirection } from '@/types/source';
import { buildMarkdownH2Sections } from '@/utils/markdownChapters';
import type { SourcePage } from '@/types/source';
import { comicReadingPercent } from '@/utils/comicProgress';
import { rememberPdfPageCount } from '@/utils/pdfPageCounts';
import { useReadingJumps } from '@/features/reader/composables/useReadingJumps';
import { findSectionIndexByOffset } from '@/features/reader/utils/readerSections';
import { openPdfDocument, readPdfOutline, type PDFDocumentProxy, type PdfOutlineEntry } from '@/utils/pdfDocument';
import {
  measureReadingBlocks,
  offsetAtScroll,
  scrollAtOffset,
  withReadingAnchors,
  type MeasuredReadingBlocks,
  type ReadingAnchor
} from '@/features/reader/utils/readingPosition';
import type { Book, ReaderSection, ReadingProgress } from '@/types/book';
import { connectionErrorKey } from '@/utils/connectionError';
import { t } from '@/i18n';

function clampOffset(offset: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(total, Math.round(offset)));
}

function buildSingleSection(content: string): ReaderSection[] {
  return [
    {
      index: 0,
      startOffset: 0,
      endOffset: content.length,
      title: t('reader.sections.singleSectionTitle'),
      text: content
    }
  ];
}

const SCROLL_SETTLE_PASSES = 8;

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 16);
  });
}

async function nextLayout(): Promise<void> {
  await nextFrame();
  await nextFrame();
  await nextTick();
}

function readAnchors(el: HTMLElement, origin: number): ReadingAnchor[] {
  return [...el.querySelectorAll<HTMLElement>('[data-reading-start]')].flatMap((slot) => {
    const rect = (slot.firstElementChild ?? slot).getBoundingClientRect();
    if (!(rect.bottom > rect.top)) return [];
    return [{
      charStart: Number(slot.dataset.readingStart),
      charEnd: Number(slot.dataset.readingEnd),
      top: rect.top - origin,
      bottom: rect.bottom - origin
    }];
  });
}

function readBlockLayout(el: HTMLElement, length: number): MeasuredReadingBlocks | null {
  const items = [...el.querySelectorAll<HTMLElement>('[data-window-index]')];
  if (items.length === 0) return null;
  const origin = el.getBoundingClientRect().top - el.scrollTop;
  const rects = items.map((item) => item.getBoundingClientRect());
  const measured = measureReadingBlocks(
    items.map((item) => Number(item.dataset.windowWeight)),
    rects.map((rect) => rect.top - origin),
    rects[rects.length - 1].bottom - origin,
    length
  );
  return measured && withReadingAnchors(measured, readAnchors(el, origin));
}

function pdfAssetName(sourceText: string): string {
  const name = originalFileName(sourceText);
  if (!name) throw new Error(t('reader.pdf.unreadable'));
  return name;
}

function pdfPages(count: number): SourcePage[] {
  return Array.from({ length: count }, (_, index) => ({ name: String(index + 1), missing: false }));
}

type PdfOutline = PdfOutlineEntry[] | 'loading' | 'unreadable';

type ScrollAnchor = (el: HTMLElement) => number | null;

export function useReader(bookID: () => string) {
  const book = ref<Book | null>(null);
  const title = ref('');
  const bookFormat = ref('txt');
  const currentSourceId = ref('');
  const content = ref('');
  const pages = ref<SourcePage[]>([]);
  const pageDirection = ref<PageDirection>('ltr');
  const pdfDocument = shallowRef<PDFDocumentProxy | null>(null);
  const pdfOutline = shallowRef<PdfOutline>('loading');
  const isPaged = computed(() => isPagedFormat(bookFormat.value));
  const totalOffset = computed(() => isPaged.value ? Math.max(0, pages.value.length - 1) : content.value.length);
  const percentAt = (offset: number) => isPaged.value
    ? comicReadingPercent(offset, pages.value.length)
    : (totalOffset.value > 0 ? Math.max(0, Math.min(100, Math.round(offset / totalOffset.value * 100))) : 0);
  const sections = ref<ReaderSection[]>([]);
  const currentSectionIndex = ref(0);
  const currentSection = computed<ReaderSection | null>(
    () => sections.value[currentSectionIndex.value] ?? sections.value[0] ?? null
  );
  const progress = ref<ReadingProgress | null>(null);
  const loading = ref(false);
  const error = ref('');
  const currentOffset = ref(0);
  const readerRef = ref<HTMLDivElement | null>(null);
  const jumps = useReadingJumps();
  let fetchGeneration = 0;
  let scrollSyncGeneration = 0;
  let syncingScroll = false;
  let scrolledSinceSync = false;
  let scrollAnchor: ScrollAnchor | null = null;

  const {
    saveError,
    setBaseline: setProgressBaseline,
    update: updateAutosaveOffset,
    flush: flushReadingProgress,
    start: startProgressAutosave,
    stop: stopProgressAutosave
  } = useReadingProgressAutosave(
    async (savedBookID, offset, at) => {
      await getBookshelfProvider().saveReadProgress(savedBookID, { char_offset: offset, at });
    },
    (stagedBookID, offset, at) => stageDesktopReadingProgress(stagedBookID, offset, at)
  );

  function normalizeProgress(next: ReadingProgress): ReadingProgress {
    const total = totalOffset.value;
    const clampedOffset = clampOffset(next.char_offset, total);
    const percent = percentAt(clampedOffset);

    return {
      ...next,
      char_offset: clampedOffset,
      percent
    };
  }

  function updateProgressByOffset(nextOffset: number): void {
    const total = totalOffset.value;
    const clamped = clampOffset(nextOffset, total);
    const percent = percentAt(clamped);

    currentOffset.value = clamped;
    updateAutosaveOffset(clamped);
    if (progress.value) {
      progress.value = {
        ...progress.value,
        char_offset: clamped,
        percent
      };
      return;
    }

    progress.value = {
      char_offset: clamped,
      percent
    };
  }

  async function syncScrollToOffset(offset: number, anchor: ScrollAnchor | null = null): Promise<void> {
    if (isPaged.value) return;
    scrollAnchor = anchor;
    const generation = ++scrollSyncGeneration;
    syncingScroll = false;
    scrolledSinceSync = false;
    await nextTick();

    const section = currentSection.value;
    const el = readerRef.value;
    if (!el || !section) {
      return;
    }

    const maxScrollTop = el.scrollHeight - el.clientHeight;
    if (maxScrollTop <= 0) {
      return;
    }

    const sectionLength = section.endOffset - section.startOffset;
    if (sectionLength <= 0) {
      el.scrollTop = 0;
      return;
    }

    const localOffset = Math.max(0, Math.min(sectionLength, offset - section.startOffset));
    if (!readBlockLayout(el, sectionLength)) {
      el.scrollTop = Math.round(maxScrollTop * (localOffset / sectionLength));
      return;
    }

    syncingScroll = true;
    let scrolledElsewhere = false;
    let previousHeight = -1;
    try {
      for (let pass = 0; pass < SCROLL_SETTLE_PASSES; pass += 1) {
        const layout = readBlockLayout(el, sectionLength);
        if (!layout) break;
        const anchored = anchor?.(el) ?? null;
        const target = Math.min(el.scrollHeight - el.clientHeight, anchored ?? scrollAtOffset(layout, localOffset));
        const height = el.scrollHeight;
        const located = anchor === null || anchored !== null;
        if (located && height === previousHeight && Math.abs(target - el.scrollTop) <= 1) break;
        previousHeight = height;
        el.scrollTop = target;
        const settledTop = el.scrollTop;
        await nextLayout();
        if (generation !== scrollSyncGeneration) return;
        if (Math.abs(el.scrollTop - settledTop) > 1) {
          scrolledElsewhere = true;
          break;
        }
      }
    } finally {
      if (generation === scrollSyncGeneration) syncingScroll = false;
    }
    if (scrolledElsewhere) onScroll();
  }

  async function syncSectionAndScrollByOffset(offset: number): Promise<void> {
    const safeOffset = clampOffset(offset, totalOffset.value);
    const sectionIdx = findSectionIndexByOffset(sections.value, safeOffset);
    currentSectionIndex.value = sectionIdx;
    updateProgressByOffset(safeOffset);
    await syncScrollToOffset(safeOffset);
  }

  async function fetchReaderData(): Promise<void> {
    const requestedBookID = bookID();
    const generation = ++fetchGeneration;
    loading.value = true;
    error.value = '';
    book.value = null;
    title.value = '';
    releasePdfDocument();
    jumps.clear();
    let restoredOffset: number | null = null;

    try {
      await flushReadingProgress();
      if (generation !== fetchGeneration) {
        return;
      }

      const provider = getBookshelfProvider();
      const loaded = await provider.getBook(requestedBookID);
      if (generation !== fetchGeneration) {
        return;
      }
      title.value = loaded.title ?? (loaded as { meta?: { title?: string } }).meta?.title ?? requestedBookID;

      const sourceID = loaded.current_source ?? '';
      const bookContent = () => provider.getBookContent(requestedBookID).then((result) => result.content);
      const [sourceContent, currentProgress, sourceMeta] = await Promise.all([
        sourceID
          ? provider.getSourceContent(requestedBookID, sourceID).catch(bookContent)
          : bookContent(),
        provider.getReadProgress(requestedBookID),
        sourceID
          ? provider.getSource(requestedBookID, sourceID).catch(() => undefined)
          : Promise.resolve(undefined)
      ]);
      if (generation !== fetchGeneration) {
        return;
      }

      book.value = loaded;
      currentSourceId.value = sourceID;
      bookFormat.value = resolveReadingFormat(sourceMeta?.format, loaded.format);
      content.value = isFileFormat(bookFormat.value) ? '' : sourceContent;

      const direction = sourceMeta?.page_direction ?? 'ltr';
      pageDirection.value = direction === 'ttb' && bookFormat.value !== 'images' ? 'ltr' : direction;
      const pageList = bookFormat.value === 'images'
        ? await provider.getSourcePages(requestedBookID, sourceID)
        : null;
      if (generation !== fetchGeneration) return;
      pages.value = pageList?.pages ?? [];
      if (bookFormat.value === 'pdf') {
        const doc = await openPdfDocument(
          await (await provider.getSourceAsset(requestedBookID, sourceID, pdfAssetName(sourceContent))).arrayBuffer()
        );
        if (generation !== fetchGeneration) {
          void doc.loadingTask.destroy();
          return;
        }
        pdfDocument.value = doc;
        void loadPdfOutline(doc);
        pages.value = pdfPages(doc.numPages);
        rememberPdfPageCount(requestedBookID, sourceID, doc.numPages);
      }

      sections.value = isPaged.value
        ? pages.value.map((_, index) => ({
            index, startOffset: index, endOffset: index + 1,
            title: t('reader.comic.page', { page: index + 1 }), text: ''
          }))
        : isFileFormat(bookFormat.value)
        ? []
        : bookFormat.value === 'md'
        ? buildMarkdownH2Sections(content.value)
        : buildSingleSection(content.value);

      const normalized = normalizeProgress(currentProgress);
      const effectiveOffset = setProgressBaseline(
        requestedBookID,
        normalized.char_offset,
        !(currentProgress.unread && isPaged.value && pages.value.length > 0)
      );
      const effectiveProgress = normalizeProgress({ char_offset: effectiveOffset });
      progress.value = effectiveProgress;
      restoredOffset = effectiveProgress.char_offset;

      if (isReadableFormat(bookFormat.value)) {
        try {
          await provider.addReadHistory(requestedBookID);
        } catch (err) {
          console.warn('Failed to update read history', err);
        }
      }
    } catch (err) {
      if (generation === fetchGeneration) {
        const key = connectionErrorKey(err);
        error.value = key ? t(key) : err instanceof Error ? err.message : t('reader.errors.loadFailed');
      }
    } finally {
      if (generation === fetchGeneration) {
        loading.value = false;
      }
    }

    if (generation === fetchGeneration && restoredOffset !== null) {
      await syncSectionAndScrollByOffset(restoredOffset);
    }
  }

  function onScroll(): void {
    if (isPaged.value) return;
    const el = readerRef.value;
    const section = currentSection.value;
    if (!el || !section) {
      return;
    }

    if (syncingScroll) return;
    scrolledSinceSync = true;
    scrollAnchor = null;

    const sectionLength = Math.max(0, section.endOffset - section.startOffset);
    const layout = readBlockLayout(el, sectionLength);
    const max = el.scrollHeight - el.clientHeight;
    const localOffset = layout
      ? offsetAtScroll(layout, el.scrollTop)
      : Math.round(sectionLength * (max > 0 ? el.scrollTop / max : 0));
    const nextGlobalOffset = section.startOffset + localOffset;
    updateProgressByOffset(nextGlobalOffset);
  }

  async function goToSection(index: number): Promise<void> {
    if (sections.value.length === 0) {
      return;
    }

    const clampedIndex = Math.max(0, Math.min(sections.value.length - 1, Math.trunc(index)));
    currentSectionIndex.value = clampedIndex;
    const section = sections.value[clampedIndex];
    updateProgressByOffset(section.startOffset);
    void flushReadingProgress();
    await syncScrollToOffset(section.startOffset);
    readerRef.value?.focus();
  }

  function reachPage(index: number): void {
    currentSectionIndex.value = index;
    updateProgressByOffset(index);
  }

  async function goPrevSection(): Promise<void> {
    await goToSection(currentSectionIndex.value - 1);
  }

  async function goNextSection(): Promise<void> {
    await goToSection(currentSectionIndex.value + 1);
  }

  async function goPrevSectionEnd(): Promise<void> {
    const index = currentSectionIndex.value - 1;
    const section = sections.value[index];
    if (!section) return;
    currentSectionIndex.value = index;
    const lastOffset = Math.max(section.startOffset, section.endOffset - 1);
    updateProgressByOffset(lastOffset);
    void flushReadingProgress();
    await syncScrollToOffset(section.endOffset);
    readerRef.value?.focus();
  }

  function visibleOffset(): number {
    const el = readerRef.value;
    const section = currentSection.value;
    if (!el || !section || syncingScroll) return currentOffset.value;
    const layout = readBlockLayout(el, section.endOffset - section.startOffset);
    if (!layout) return currentOffset.value;
    const expected = Math.min(
      el.scrollHeight - el.clientHeight,
      scrollAtOffset(layout, currentOffset.value - section.startOffset)
    );
    if (Math.abs(expected - el.scrollTop) <= 1) return currentOffset.value;
    return section.startOffset + offsetAtScroll(layout, el.scrollTop);
  }

  async function moveToOffset(offset: number): Promise<void> {
    const moved = syncSectionAndScrollByOffset(offset);
    void flushReadingProgress();
    await moved;
  }

  async function jumpToOffset(offset: number, byKeyboard = false): Promise<void> {
    const target = clampOffset(offset, totalOffset.value);
    jumps.record(visibleOffset(), target, byKeyboard ? 'keyboard' : null);
    await moveToOffset(target);
    if (!byKeyboard) readerRef.value?.focus();
  }

  async function jumpToSection(index: number): Promise<void> {
    const section = sections.value[index];
    if (!section) return;
    jumps.record(visibleOffset(), section.startOffset);
    await goToSection(index);
  }

  function recordPageJump(from: number, to: number, byKeyboard: boolean): void {
    jumps.record(from, to, byKeyboard ? 'keyboard' : null);
  }

  async function jumpToSearchHit(hit: { sectionIndex: number; offset: number }, anchor: ScrollAnchor): Promise<void> {
    jumps.record(visibleOffset(), hit.offset, 'search');
    currentSectionIndex.value = hit.sectionIndex;
    updateProgressByOffset(hit.offset);
    await syncScrollToOffset(hit.offset, anchor);
    if (scrollAnchor !== anchor) return;
    updateProgressByOffset(visibleOffset());
    void flushReadingProgress();
  }

  async function jumpBack(): Promise<void> {
    const target = jumps.back(visibleOffset());
    if (target !== null) await moveToOffset(target);
  }

  async function jumpForward(): Promise<void> {
    const target = jumps.forward(visibleOffset());
    if (target !== null) await moveToOffset(target);
  }

  async function markFinished(): Promise<void> {
    updateProgressByOffset(totalOffset.value);
    await flushReadingProgress();
  }

  async function syncCurrentScroll(): Promise<void> {
    await syncScrollToOffset(currentOffset.value, scrollAnchor);
  }

  function onImageLoad(event: Event): void {
    if (event.target instanceof HTMLImageElement && !scrolledSinceSync) void syncCurrentScroll();
  }

  const contentResize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    if (!syncingScroll && !scrolledSinceSync) void syncCurrentScroll();
  });

  async function loadPdfOutline(doc: PDFDocumentProxy): Promise<void> {
    const outline = await readPdfOutline(doc).catch((): PdfOutline => 'unreadable');
    if (pdfDocument.value === doc) pdfOutline.value = outline;
  }

  function releasePdfDocument(): void {
    void pdfDocument.value?.loadingTask.destroy();
    pdfDocument.value = null;
    pdfOutline.value = 'loading';
  }

  onScopeDispose(() => {
    fetchGeneration += 1;
    contentResize?.disconnect();
    releasePdfDocument();
  });

  watch(readerRef, (el, previous) => {
    previous?.removeEventListener('load', onImageLoad, true);
    el?.addEventListener('load', onImageLoad, true);
    contentResize?.disconnect();
    for (const child of el?.children ?? []) contentResize?.observe(child);
  });

  return {
    book,
    title,
    bookFormat,
    currentSourceId,
    content,
    pages,
    pdfDocument,
    pdfOutline,
    pageDirection,
    sections,
    currentSectionIndex,
    currentSection,
    currentOffset,
    totalOffset,
    canJumpBack: jumps.canJumpBack,
    canJumpForward: jumps.canJumpForward,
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
    endSearchJumps: jumps.endRun,
    jumpBack,
    jumpForward,
    syncCurrentScroll,
    markFinished,
    flushReadingProgress,
    startProgressAutosave,
    stopProgressAutosave
  };
}
