import type { Book, Contents, Section } from '@likecoin/epub-ts';
import { EpubCFI } from '@likecoin/epub-ts';
import { rangeOf, type CollectedText } from '@/features/reader/utils/blockText';
import {
  describeMatch,
  findMatches,
  MAX_SEARCH_HITS,
  nextTask,
  SEARCH_SLICE_MS,
  type SearchMatchText,
  type SearchProgress
} from '@/features/reader/utils/bookTextSearch';
import { paintDocumentHighlights } from '@/features/reader/utils/searchHighlight';
import { SEPARATING_ELEMENTS } from '@/utils/safeHtml';
import { foldWithOffsets } from '@/utils/searchFold';
import { decodeFragment, loadSectionDocument } from './epubLocations';

const SKIPPED_ELEMENTS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'RT', 'RP', 'RTC']);

export interface EpubSearchHit extends SearchMatchText {
  sectionIndex: number;
  spineIndex: number;
  blockIndex: number;
  occurrence: number;
}

interface ChapterStart {
  blockIndex: number;
  chapter: number;
}

interface SectionText {
  blocks: { text: string; folded: string }[];
  chapters: ChapterStart[];
}

export interface EpubSearch {
  find(foldedQuery: string, progress: SearchProgress<EpubSearchHit>): Promise<void>;
  cfiOf(hit: EpubSearchHit, foldedQuery: string): Promise<string | null>;
}

function collectBlocks(body: Element): { blocks: CollectedText[]; anchors: Map<string, number> } {
  const blocks: CollectedText[] = [];
  const anchors = new Map<string, number>();
  let block: CollectedText = { text: '', pieces: [] };

  function endBlock(): void {
    if (/\S/.test(block.text)) blocks.push(block);
    block = { text: '', pieces: [] };
  }

  function visit(element: Element): void {
    if (SKIPPED_ELEMENTS.has(element.tagName.toUpperCase())) return;
    if (element.tagName === 'BR') {
      block.text += '\n';
      return;
    }
    const separates = SEPARATING_ELEMENTS.has(element.tagName);
    if (separates) endBlock();
    if (element.id && !anchors.has(element.id)) anchors.set(element.id, blocks.length);
    for (let node = element.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === Node.ELEMENT_NODE) visit(node as Element);
      else if (node.nodeType === Node.TEXT_NODE) {
        block.pieces.push({ node: node as Text, start: block.text.length });
        block.text += (node as Text).data;
      }
    }
    if (separates) endBlock();
  }

  visit(body);
  endBlock();
  return { blocks, anchors };
}

function rangesIn(block: CollectedText, foldedQuery: string): Range[] {
  return findMatches(block.text, foldedQuery).flatMap(({ start, end }) => rangeOf(block, start, end) ?? []);
}

function hitRange(blocks: CollectedText[], foldedQuery: string, hit: EpubSearchHit): Range | null {
  const block = blocks[hit.blockIndex];
  return block ? rangesIn(block, foldedQuery)[hit.occurrence] ?? null : null;
}

export function createEpubSearch(book: Book, tocTargets: readonly string[]): EpubSearch {
  const sections: Section[] = [];
  book.spine.each((section: Section) => sections.push(section));
  const tocSections = tocTargets.map((target) => book.spine.get(target)?.index);
  const texts = new Map<Section, Promise<SectionText>>();

  async function read(section: Section): Promise<SectionText> {
    const { blocks, anchors } = collectBlocks((await loadSectionDocument(book, section)).body);
    const chapters = tocTargets.flatMap((target, chapter) =>
      tocSections[chapter] === section.index
        ? [{ blockIndex: anchors.get(decodeFragment(target)) ?? 0, chapter }]
        : []
    );
    return {
      blocks: blocks.map(({ text }) => ({ text, folded: foldWithOffsets(text).text })),
      chapters: chapters.sort((a, b) => a.blockIndex - b.blockIndex)
    };
  }

  function textOf(section: Section): Promise<SectionText> {
    let text = texts.get(section);
    if (!text) {
      text = read(section).catch(() => ({ blocks: [], chapters: [] }));
      texts.set(section, text);
    }
    return text;
  }

  return {
    async find(foldedQuery, { isStale, onHits }) {
      const hits: EpubSearchHit[] = [];
      let chapter = -1;
      let sliceStart = performance.now();
      for (const section of sections) {
        const { blocks, chapters } = await textOf(section);
        if (isStale()) return;
        let nextChapter = 0;
        for (const [blockIndex, { text, folded }] of blocks.entries()) {
          while (chapters[nextChapter]?.blockIndex <= blockIndex) chapter = chapters[nextChapter++].chapter;
          if (performance.now() - sliceStart > SEARCH_SLICE_MS) {
            onHits([...hits]);
            await nextTask();
            if (isStale()) return;
            sliceStart = performance.now();
          }
          if (!folded.includes(foldedQuery)) continue;
          for (const [occurrence, match] of findMatches(text, foldedQuery).entries()) {
            hits.push({
              sectionIndex: chapter + 1,
              spineIndex: section.index!,
              blockIndex,
              occurrence,
              ...describeMatch(text, match)
            });
            if (hits.length >= MAX_SEARCH_HITS) {
              onHits(hits);
              return;
            }
          }
        }
        chapter = chapters.at(-1)?.chapter ?? chapter;
      }
      onHits(hits);
    },
    async cfiOf(hit, foldedQuery) {
      const section = sections.find(({ index }) => index === hit.spineIndex)!;
      const range = hitRange(collectBlocks((await loadSectionDocument(book, section)).body).blocks, foldedQuery, hit);
      range?.collapse(true);
      return range && new EpubCFI(range, section.cfiBase).toString();
    }
  };
}

export function createEpubHighlighter(shownPages: () => Contents[]) {
  let marked: { foldedQuery: string; hit: EpubSearchHit } | null = null;
  const painted = new WeakMap<Document, { foldedQuery: string; blocks: CollectedText[]; ranges: Range[] }>();

  function paint(): void {
    for (const { document: page, sectionIndex } of shownPages()) {
      if (!marked) {
        if (painted.delete(page)) paintDocumentHighlights(page, [], null);
        continue;
      }
      const { foldedQuery, hit } = marked;
      let found = painted.get(page);
      if (found?.foldedQuery !== foldedQuery) {
        const blocks = found?.blocks ?? collectBlocks(page.body).blocks;
        found = { foldedQuery, blocks, ranges: blocks.flatMap((block) => rangesIn(block, foldedQuery)) };
        painted.set(page, found);
      }
      const current = hit.spineIndex === sectionIndex ? hitRange(found.blocks, foldedQuery, hit) : null;
      paintDocumentHighlights(page, found.ranges, current);
    }
  }

  return {
    paint,
    mark(hit: EpubSearchHit | null, foldedQuery: string): void {
      marked = hit && { hit, foldedQuery };
      paint();
    }
  };
}
