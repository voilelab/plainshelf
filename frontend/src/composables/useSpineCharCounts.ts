import { watch } from 'vue';
import type { Book } from '@/types/book';
import { useCharCountIndex } from './useCharCountIndex';
import { useShelfCapabilities } from './useShelfCapabilities';

export function useSpineCharCounts(books: () => readonly Book[]) {
  const { counts, refresh } = useCharCountIndex();
  const { charCount: supported } = useShelfCapabilities();

  watch(
    () => supported.value && books().some((book) => book.char_count === undefined && !counts.value.has(book.id)),
    (missing) => {
      if (missing) void refresh();
    },
    { immediate: true }
  );

  return counts;
}
