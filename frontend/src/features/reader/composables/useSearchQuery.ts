import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue';
import type { SearchProgress } from '@/features/reader/utils/bookTextSearch';
import { foldForSearch } from '@/utils/searchFold';

const SEARCH_DELAY_MS = 150;

export function useSearchQuery<Hit>(find: (foldedQuery: string, progress: SearchProgress<Hit>) => Promise<void>) {
  const query = ref('');
  const hits = shallowRef<Hit[]>([]);
  const current = ref<number | null>(null);
  const searching = ref(false);
  const foldedQuery = computed(() => foldForSearch(query.value));
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function run(): Promise<void> {
    const started = ++generation;
    await find(foldedQuery.value, {
      isStale: () => started !== generation,
      onHits: (found) => { if (started === generation) hits.value = found; }
    });
    if (started === generation) searching.value = false;
  }

  function stop(): void {
    generation += 1;
    clearTimeout(timer);
  }

  function restart(): void {
    stop();
    current.value = null;
    hits.value = [];
    searching.value = foldedQuery.value !== '';
    if (searching.value) timer = setTimeout(() => void run(), SEARCH_DELAY_MS);
  }

  watch(foldedQuery, restart);
  onScopeDispose(stop);

  return { query, foldedQuery, hits, current, searching, restart };
}
