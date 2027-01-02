import { parseReaderBlocks } from '@/features/reader/utils/parseReaderBlocks';
import { markdownBlockWeight, textBlockWeight } from '@/features/reader/utils/estimateBlockHeight';
import { collectText } from '@/features/reader/utils/blockText';
import { renderMarkdownBlocks } from '@/utils/renderMarkdownBlocks';
import { sanitizeHtml } from '@/utils/safeHtml';
import { foldWithOffsets } from '@/utils/searchFold';
import type { ReaderSection } from '@/types/book';

export const MAX_SEARCH_HITS = 500;
export const SEARCH_SLICE_MS = 12;
const CONTEXT_BEFORE = 24;
const CONTEXT_AFTER = 48;

export interface SearchMatchText {
  before: string;
  match: string;
  after: string;
}

export interface SearchHit extends SearchMatchText {
  sectionIndex: number;
  blockIndex: number;
  occurrence: number;
  offset: number;
}

export interface SearchProgress<Hit> {
  isStale: () => boolean;
  onHits: (hits: Hit[]) => void;
}

interface TextMatch {
  start: number;
  end: number;
}

interface SearchBlock {
  weight: number;
  readText: () => string;
  text?: string;
  folded?: string;
}

const sectionBlocks = new WeakMap<ReaderSection, SearchBlock[]>();

function htmlText(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = sanitizeHtml(html, 'reader');
  return collectText(template.content).text;
}

function blocksOf(section: ReaderSection, bookFormat: string): SearchBlock[] {
  let blocks = sectionBlocks.get(section);
  if (!blocks) {
    blocks = bookFormat === 'md'
      ? renderMarkdownBlocks(section.text).map((block) => ({
          weight: markdownBlockWeight(block),
          readText: () => htmlText(block.html)
        }))
      : parseReaderBlocks(section.text).map((block) => ({
          weight: textBlockWeight(block),
          readText: () => block.text
        }));
    sectionBlocks.set(section, blocks);
  }
  return blocks;
}

export function findMatches(text: string, foldedQuery: string): TextMatch[] {
  if (!foldedQuery) return [];
  const folded = foldWithOffsets(text);
  const matches: TextMatch[] = [];
  let from = folded.text.indexOf(foldedQuery);
  while (from >= 0) {
    const next = from + foldedQuery.length;
    matches.push({ start: folded.starts[from], end: folded.ends[next - 1] });
    from = folded.text.indexOf(foldedQuery, next);
  }
  return matches;
}

function excerpt(text: string): string {
  return text.replace(/^[\udc00-\udfff]|[\ud800-\udbff]$/g, '').replace(/\s+/g, ' ');
}

export function describeMatch(text: string, { start, end }: TextMatch): SearchMatchText {
  return {
    before: excerpt(text.slice(Math.max(0, start - CONTEXT_BEFORE), start)),
    match: excerpt(text.slice(start, end)),
    after: excerpt(text.slice(end, end + CONTEXT_AFTER))
  };
}

export function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}

export async function searchSections(
  sections: readonly ReaderSection[],
  bookFormat: string,
  foldedQuery: string,
  options: SearchProgress<SearchHit>
): Promise<void> {
  const hits: SearchHit[] = [];
  let sliceStart = performance.now();
  for (const section of sections) {
    const blocks = blocksOf(section, bookFormat);
    const total = blocks.reduce((sum, block) => sum + block.weight, 0);
    let before = 0;
    for (const [blockIndex, block] of blocks.entries()) {
      if (performance.now() - sliceStart > SEARCH_SLICE_MS) {
        options.onHits([...hits]);
        await nextTask();
        if (options.isStale()) return;
        sliceStart = performance.now();
      }
      const text = (block.text ??= block.readText());
      block.folded ??= foldWithOffsets(text).text;
      if (block.folded.includes(foldedQuery)) {
        for (const [occurrence, match] of findMatches(text, foldedQuery).entries()) {
          const passed = before + block.weight * (match.start / text.length);
          hits.push({
            sectionIndex: section.index,
            blockIndex,
            occurrence,
            offset: section.startOffset + Math.floor((passed / total) * (section.endOffset - section.startOffset)),
            ...describeMatch(text, match)
          });
          if (hits.length >= MAX_SEARCH_HITS) {
            options.onHits(hits);
            return;
          }
        }
      }
      before += block.weight;
    }
  }
  options.onHits(hits);
}
