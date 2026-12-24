export const STRIP_DEFAULT_RATIO = 1.5;
const STRIP_MAX_WIDTH = 800;
const STRIP_PRELOAD_PAGES = 2;

export function stripWidth(available: number, zoom: number): number {
  return Math.round(Math.min(available, STRIP_MAX_WIDTH) * zoom / 100);
}

export function stripOffsets(count: number, width: number, ratioOf: (index: number) => number): number[] {
  const offsets = [0];
  for (let index = 0; index < count; index++) {
    offsets.push(offsets[index] + Math.max(1, Math.round(width * ratioOf(index))));
  }
  return offsets;
}

export function stripPageAt(offsets: number[], y: number): number {
  let low = 0;
  let high = Math.max(0, offsets.length - 2);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (offsets[middle] <= y) low = middle;
    else high = middle - 1;
  }
  return low;
}

export function stripWindow(offsets: number[], top: number, height: number): number[] {
  const last = offsets.length - 2;
  const from = Math.max(0, stripPageAt(offsets, top) - STRIP_PRELOAD_PAGES);
  const to = Math.min(last, stripPageAt(offsets, top + height) + STRIP_PRELOAD_PAGES);
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, position) => from + position);
}
