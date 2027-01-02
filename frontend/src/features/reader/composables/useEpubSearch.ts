import { computed, nextTick, watch, type Ref } from 'vue';
import { useSearchQuery } from '@/features/reader/composables/useSearchQuery';
import type { EpubSearchHit } from '@/features/reader/utils/epubSearch';
import type { EpubViewer } from '@/features/reader/utils/epubViewer';

interface EpubSearchOptions {
  viewer: Ref<EpubViewer | null>;
  position: () => string | undefined;
  jumpTo: (cfi: string) => Promise<void>;
  onClose: () => void;
}

export function useEpubSearch({ viewer, position, jumpTo, onClose }: EpubSearchOptions) {
  const { query, foldedQuery, hits, current, searching, restart } = useSearchQuery<EpubSearchHit>(
    async (wanted, progress) => viewer.value?.search.find(wanted, progress)
  );
  const active = computed(() => current.value !== null);
  let selection = 0;
  let shownHit: { cfi: string; position: string | undefined } | null = null;

  async function select(index: number): Promise<void> {
    const hit = hits.value[index];
    const opened = viewer.value;
    if (!hit || !opened) return;
    const selected = ++selection;
    const wanted = foldedQuery.value;
    current.value = index;
    opened.mark(hit, wanted);
    const [cfi] = await Promise.all([opened.search.cfiOf(hit, wanted).catch(() => null), nextTick()]);
    if (selected !== selection || !cfi) return;
    await jumpTo(cfi);
    if (selected === selection) shownHit = { cfi, position: undefined };
  }

  function arrived(): void {
    if (!shownHit) return;
    shownHit.position ??= position();
    if (shownHit.position !== position()) shownHit = null;
  }

  function close(): void {
    current.value = null;
    onClose();
  }

  watch(active, (isActive) => {
    const opened = viewer.value;
    const hit = shownHit;
    opened?.refit();
    if (isActive) return;
    selection += 1;
    shownHit = null;
    opened?.mark(null, '');
    if (hit) void opened?.goTo(hit.cfi);
  }, { flush: 'post' });
  watch(viewer, () => {
    query.value = '';
    shownHit = null;
    restart();
  });

  return { query, hits, current, searching, select, arrived, close };
}
