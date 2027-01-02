import { onScopeDispose, toRaw, watch, type Ref } from 'vue';
import { useSearchQuery } from '@/features/reader/composables/useSearchQuery';
import { searchSections, type SearchHit } from '@/features/reader/utils/bookTextSearch';
import {
  clearSearchHighlights,
  findHitRange,
  hitScrollTop,
  paintSearchHighlights
} from '@/features/reader/utils/searchHighlight';
import type { ReaderSection } from '@/types/book';

interface BookSearchOptions {
  bookID: () => string;
  sections: Ref<ReaderSection[]>;
  bookFormat: Ref<string>;
  readerRef: Ref<HTMLDivElement | null>;
  paged: () => boolean;
  jumpToHit: (hit: SearchHit, anchor: (el: HTMLElement) => number | null) => Promise<void>;
  onClose: () => void;
}

export function useBookSearch(options: BookSearchOptions) {
  const { query, foldedQuery, hits, current, searching, restart } = useSearchQuery<SearchHit>((wanted, progress) =>
    searchSections(options.sections.value.map(toRaw), options.bookFormat.value, wanted, progress)
  );
  let frame = 0;

  function paint(): void {
    frame = 0;
    const el = options.readerRef.value;
    const hit = current.value === null ? undefined : hits.value[current.value];
    if (el && hit) paintSearchHighlights(el, foldedQuery.value, findHitRange(el, foldedQuery.value, hit));
  }

  const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(paint);
  });

  function stopPainting(): void {
    mutations?.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
  }

  watch([current, options.readerRef], ([index, el], [previousIndex]) => {
    stopPainting();
    if (index === null || !el) {
      if (previousIndex !== null) clearSearchHighlights();
      return;
    }
    mutations?.observe(el, { childList: true, subtree: true, characterData: true });
    paint();
  }, { flush: 'post' });

  function select(index: number): void {
    const hit = hits.value[index];
    if (!hit) return;
    current.value = index;
    const wanted = foldedQuery.value;
    void options.jumpToHit(hit, (el) => {
      const range = findHitRange(el, wanted, hit);
      return range && hitScrollTop(el, range, options.paged());
    });
  }

  function close(): void {
    current.value = null;
    options.onClose();
  }

  watch(options.bookID, () => {
    query.value = '';
    close();
  });
  watch(options.sections, restart);
  onScopeDispose(() => {
    stopPainting();
    if (current.value !== null) clearSearchHighlights();
  });

  return { query, hits, current, searching, select, close };
}
