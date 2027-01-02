import { collectText, rangeOf } from '@/features/reader/utils/blockText';
import { findMatches, type SearchHit } from '@/features/reader/utils/bookTextSearch';
import { viewTopOf, zoomOf } from '@/features/reader/utils/screenPage';

const ALL_HITS = 'reader-search';
const CURRENT_HIT = 'reader-search-current';
const HIT_VIEW_FRACTION = 0.3;

function supportsHighlights(): boolean {
  return typeof Highlight !== 'undefined' && typeof CSS !== 'undefined' && 'highlights' in CSS;
}

function blockRanges(block: Element, foldedQuery: string): Range[] {
  const collected = collectText(block);
  return findMatches(collected.text, foldedQuery).flatMap(({ start, end }) => rangeOf(collected, start, end) ?? []);
}

export function findHitRange(el: HTMLElement, foldedQuery: string, hit: SearchHit): Range | null {
  const block = el.querySelector(`[data-window-index="${hit.blockIndex}"]`);
  return block ? blockRanges(block, foldedQuery)[hit.occurrence] ?? null : null;
}

export function hitScrollTop(el: HTMLElement, range: Range, paged: boolean): number {
  const line = range.getClientRects()[0] ?? range.getBoundingClientRect();
  const top = el.scrollTop + (line.top - viewTopOf(el)) / zoomOf(el);
  return Math.max(0, Math.floor(paged ? top : top - el.clientHeight * HIT_VIEW_FRACTION));
}

export function clearSearchHighlights(): void {
  if (supportsHighlights()) {
    CSS.highlights.delete(ALL_HITS);
    CSS.highlights.delete(CURRENT_HIT);
  } else {
    window.getSelection()?.removeAllRanges();
  }
}

export function paintSearchHighlights(el: HTMLElement, foldedQuery: string, current: Range | null): void {
  if (!supportsHighlights()) {
    if (!current) return;
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(current);
    return;
  }
  const ranges = [...el.querySelectorAll('[data-window-index]')].flatMap((block) => blockRanges(block, foldedQuery));
  CSS.highlights.set(ALL_HITS, new Highlight(...ranges));
  const highlight = new Highlight(...(current ? [current] : []));
  highlight.priority = 1;
  CSS.highlights.set(CURRENT_HIT, highlight);
}

const PAGE_HIGHLIGHT_STYLE = `
  ::highlight(${ALL_HITS}) { background-color: rgb(255 218 102 / 0.5); }
  ::highlight(${CURRENT_HIT}) { background-color: #2b2620; color: #fff; }
`;

export function paintDocumentHighlights(page: Document, ranges: Range[], current: Range | null): void {
  const view = page.defaultView as (Window & typeof globalThis) | null;
  if (!view) return;
  if (typeof view.Highlight === 'undefined' || !view.CSS?.highlights) {
    const selection = view.getSelection();
    selection?.removeAllRanges();
    if (current) selection?.addRange(current);
    return;
  }
  if (page.adoptedStyleSheets.length === 0) {
    const sheet = new view.CSSStyleSheet();
    sheet.replaceSync(PAGE_HIGHLIGHT_STYLE);
    page.adoptedStyleSheets = [sheet];
  }
  view.CSS.highlights.set(ALL_HITS, new view.Highlight(...ranges));
  const highlight = new view.Highlight(...(current ? [current] : []));
  highlight.priority = 1;
  view.CSS.highlights.set(CURRENT_HIT, highlight);
}
