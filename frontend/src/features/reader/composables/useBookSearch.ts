import { computed, onScopeDispose, ref, toRaw, watch, type Ref } from 'vue';
import { searchSections, type SearchHit } from '@/features/reader/utils/bookTextSearch';
import {
  clearSearchHighlights,
  findHitRange,
  hitScrollTop,
  paintSearchHighlights
} from '@/features/reader/utils/searchHighlight';
import { foldForSearch } from '@/utils/searchFold';
import type { ReaderSection } from '@/types/book';

const SEARCH_DELAY_MS = 150;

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
  const query = ref('');
  const hits = ref<SearchHit[]>([]);
  const current = ref<number | null>(null);
  const searching = ref(false);
  const foldedQuery = computed(() => foldForSearch(query.value));
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;

  async function run(): Promise<void> {
    const started = ++generation;
    await searchSections(options.sections.value.map(toRaw), options.bookFormat.value, foldedQuery.value, {
      isStale: () => started !== generation,
      onHits: (found) => { hits.value = found; }
    });
    if (started === generation) searching.value = false;
  }

  function restart(): void {
    generation += 1;
    clearTimeout(timer);
    current.value = null;
    hits.value = [];
    searching.value = foldedQuery.value !== '';
    if (searching.value) timer = setTimeout(() => void run(), SEARCH_DELAY_MS);
  }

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

  watch(foldedQuery, restart);
  watch(options.bookID, () => {
    query.value = '';
    close();
  });
  watch(options.sections, restart);
  onScopeDispose(() => {
    generation += 1;
    clearTimeout(timer);
    stopPainting();
    if (current.value !== null) clearSearchHighlights();
  });

  return { query, hits, current, searching, select, close };
}
