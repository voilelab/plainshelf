import type { Book } from '@/types/book';

export type RowDropSide = 'before' | 'after';

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length || from === to) return next;
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function rowDropDestination(from: number, target: number, side: RowDropSide): number {
  const slot = side === 'after' ? target + 1 : target;
  return slot > from ? slot - 1 : slot;
}

export function seriesStartIndex(books: readonly Pick<Book, 'series'>[]): number {
  const indexes = books.map((book) => book.series?.index ?? 0).filter((index) => Number.isFinite(index) && index >= 0);
  return indexes.length > 0 ? Math.min(...indexes) : 1;
}
