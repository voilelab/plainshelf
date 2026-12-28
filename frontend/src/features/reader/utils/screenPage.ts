const MIN_STEP_FRACTION = 0.5;
const EDGE_TOLERANCE_PX = 1;
const PAGE_CLIP_TOP_PROPERTY = '--reader-page-clip-top';
const PAGE_CLIP_PROPERTY = '--reader-page-clip';

const turnCounts = new WeakMap<HTMLElement, number>();

export type ScreenPageDirection = 'previous' | 'next';

interface LineBox {
  top: number;
  bottom: number;
}

function nextPageStep(viewHeight: number, cutLineTops: readonly number[]): number {
  const minStep = viewHeight * MIN_STEP_FRACTION;
  const usable = cutLineTops.filter((top) => top > minStep && top < viewHeight);
  return usable.length > 0 ? Math.min(...usable) : viewHeight;
}

function hiddenTopHeight(cutLines: readonly LineBox[]): number {
  const slivers = cutLines.filter((line) => line.bottom > 0 && line.bottom < (line.bottom - line.top) / 2);
  return slivers.length > 0 ? Math.max(...slivers.map((line) => line.bottom)) : 0;
}

export function zoomOf(el: HTMLElement): number {
  const height = el.offsetHeight;
  return height > 0 ? el.getBoundingClientRect().height / height : 1;
}

export function viewTopOf(el: HTMLElement): number {
  return el.getBoundingClientRect().top + el.clientTop * zoomOf(el);
}

function cutLines(el: HTMLElement, viewOffset: number): LineBox[] {
  const zoom = zoomOf(el);
  const viewTop = viewTopOf(el);
  const edge = viewTop + viewOffset * zoom;
  const lines: LineBox[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement?.getBoundingClientRect();
    if (!parent || parent.top >= edge || parent.bottom <= edge) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (rect.top < edge && rect.bottom > edge) {
        lines.push({ top: (rect.top - viewTop) / zoom, bottom: (rect.bottom - viewTop) / zoom });
      }
    }
  }
  return lines;
}

function bottomStep(el: HTMLElement): number {
  const lines = cutLines(el, el.clientHeight);
  return nextPageStep(el.clientHeight, lines.map((line) => line.top));
}

function px(value: number): string {
  return `${Math.max(0, Math.round(value))}px`;
}

export function clipCutLine(el: HTMLElement): void {
  const step = bottomStep(el);
  const bottom = step < el.clientHeight ? el.offsetHeight - el.clientTop - step : 0;
  const hidden = hiddenTopHeight(cutLines(el, 0));
  el.style.setProperty(PAGE_CLIP_TOP_PROPERTY, px(hidden > 0 ? el.clientTop + hidden : 0));
  el.style.setProperty(PAGE_CLIP_PROPERTY, px(bottom));
}

export function clearCutLineClip(el: HTMLElement): void {
  el.style.removeProperty(PAGE_CLIP_TOP_PROPERTY);
  el.style.removeProperty(PAGE_CLIP_PROPERTY);
}

function afterLayout(callback: () => void): void {
  if (typeof requestAnimationFrame !== 'function') return;
  requestAnimationFrame(() => requestAnimationFrame(callback));
}

function hideTopCutLine(el: HTMLElement): void {
  const cut = cutLines(el, 0);
  if (el.scrollTop > 0 && cut.length > 0) el.scrollTop += Math.max(...cut.map((line) => line.bottom));
}

export function turnScreenPage(el: HTMLElement, direction: ScreenPageDirection): boolean {
  const maxScrollTop = el.scrollHeight - el.clientHeight;
  if (direction === 'previous') {
    if (el.scrollTop <= EDGE_TOLERANCE_PX) return false;
    el.scrollTop = Math.max(0, el.scrollTop - el.clientHeight);
    const turn = (turnCounts.get(el) ?? 0) + 1;
    turnCounts.set(el, turn);
    afterLayout(() => {
      if (turnCounts.get(el) === turn) hideTopCutLine(el);
    });
    return true;
  }
  if (el.scrollTop >= maxScrollTop - EDGE_TOLERANCE_PX) return false;
  turnCounts.set(el, (turnCounts.get(el) ?? 0) + 1);
  el.scrollTop = Math.min(maxScrollTop, el.scrollTop + bottomStep(el));
  return true;
}
