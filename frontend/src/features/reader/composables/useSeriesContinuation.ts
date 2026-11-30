import { computed, ref, watch } from 'vue';
import { useBookStore } from '@/composables/useBookStore';
import { getBookshelfProvider } from '@/providers';
import { isReaderRuntime } from '@/providers/runtime';
import type { Book } from '@/types/book';
import { seriesPosition } from '@/utils/series';

export function useSeriesContinuation(current: () => Book | null) {
  const { books, loaded, loading, fetchBooks } = useBookStore();
  const nextHasProgress = ref(false);

  const position = computed(() => {
    const book = current();
    return book && !isReaderRuntime() ? seriesPosition(books.value, book) : null;
  });
  const nextBook = computed(() => position.value?.next ?? null);

  watch(() => current()?.series?.name, (name) => {
    if (name && !isReaderRuntime() && !loaded.value && !loading.value) void fetchBooks();
  }, { immediate: true });

  watch(() => nextBook.value?.id, async (id) => {
    nextHasProgress.value = false;
    if (!id) return;
    try {
      const progress = await getBookshelfProvider().getReadProgress(id);
      if (nextBook.value?.id === id) nextHasProgress.value = progress.char_offset > 0;
    } catch {
      nextHasProgress.value = false;
    }
  }, { immediate: true });

  return { position, nextBook, nextHasProgress };
}
