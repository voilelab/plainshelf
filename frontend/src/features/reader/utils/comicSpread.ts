export function comicSpread(index: number, pageCount: number, twoPages: boolean, firstPageAlone: boolean): number[] {
  if (pageCount <= 0) return [];
  const page = Math.max(0, Math.min(pageCount - 1, index));
  if (!twoPages || (firstPageAlone && page === 0)) return [page];
  const offset = firstPageAlone ? 1 : 0;
  const first = page - (page - offset) % 2;
  return first + 1 < pageCount ? [first, first + 1] : [first];
}
