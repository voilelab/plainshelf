import { EpubCFI, Section, type Book } from '@likecoin/epub-ts';
import type { StoredEpubLocations } from '@/storage/epubLocations';
import type { ReaderSection } from '@/types/book';
import { cleanSectionHtml, ensureHead } from './epubMarkup';

const FIRST_STEP = 128;
const MAX_STARTS = 2000;
const UNREAD_ELEMENTS = new Set(['script', 'style', 'noscript']);
const BODY_PATH = '/4';

export type EpubLocations = StoredEpubLocations;

const compareCfi = (a: string, b: string): number => new EpubCFI().compare(a, b);

function firstIndex(starts: readonly string[], matches: (cfi: string) => boolean): number {
  let low = 0;
  let high = starts.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (matches(starts[middle])) high = middle;
    else low = middle + 1;
  }
  return low;
}

export function offsetOfCfi({ starts }: EpubLocations, cfi: string): number {
  return Math.max(0, firstIndex(starts, (start) => compareCfi(start, cfi) > 0) - 1);
}

export function cfiAtOffset({ starts, end }: EpubLocations, offset: number): string {
  return starts[offset] ?? end;
}

export function locationSections(
  titles: readonly string[],
  { starts, tocOffsets }: EpubLocations
): ReaderSection[] {
  const titleAt = new Map([[0, '']]);
  titles.forEach((title, entry) => {
    const offset = tocOffsets[entry];
    if (offset !== null) titleAt.set(offset, title);
  });
  const entries = [...titleAt].sort(([a], [b]) => a - b);
  return entries.map(([startOffset, title], index) => ({
    index,
    startOffset,
    endOffset: entries[index + 1]?.[0] ?? starts.length,
    title,
    text: ''
  }));
}

interface SectionPoints {
  starts: string[];
  end: string;
  anchors: Map<string, string>;
}

// epub-ts 0.7.4 counts an element's siblings again for every CFI it builds: a minute for 40,000 paragraphs in one file.
function splitSection(doc: Document, cfiBase: string, step: number): SectionPoints {
  const cfi = (path: string) => `epubcfi(${cfiBase}!${path})`;
  const starts: string[] = [];
  const anchors = new Map<string, string>();
  let end = '';
  let sinceStart = step;

  function addText(text: string, path: string): void {
    const length = text.trimEnd().length;
    if (length === 0) return;
    let position = 0;
    while (true) {
      const due = position + step - sinceStart;
      if (due >= length) break;
      position = due + text.slice(due).search(/\S/);
      starts.push(cfi(`${path}:${position}`));
      sinceStart = 0;
    }
    sinceStart = Math.min(step, sinceStart + text.length - position);
    end = cfi(`${path}:${length - 1}`);
  }

  function visit(parent: Element, path: string): void {
    if (parent.id && !anchors.has(parent.id)) anchors.set(parent.id, cfi(path));
    if (UNREAD_ELEMENTS.has(parent.localName)) return;
    let elements = 0;
    let texts = 0;
    for (let node = parent.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === Node.ELEMENT_NODE) visit(node as Element, `${path}/${(elements += 1) * 2}`);
      else if (node.nodeType === Node.TEXT_NODE) addText((node as Text).data, `${path}/${(texts += 1) * 2 - 1}`);
    }
  }

  visit(doc.body, BODY_PATH);
  if (starts.length === 0) return { starts: [cfi(BODY_PATH)], end: cfi(BODY_PATH), anchors };
  return { starts, end, anchors };
}

async function loadSectionDocument(book: Book, shown: Section): Promise<Document> {
  const copy = new Section(shown as unknown as ConstructorParameters<typeof Section>[0]);
  const source = (await copy.load(book.load.bind(book))).ownerDocument;
  ensureHead(source);
  const html = cleanSectionHtml(new XMLSerializer().serializeToString(source));
  return new DOMParser().parseFromString(html, 'text/html');
}

function whenIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 200 });
    else setTimeout(resolve);
  });
}

function decodeFragment(target: string): string {
  const fragment = target.split('#')[1] ?? '';
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

export async function computeEpubLocations(
  book: Book,
  tocTargets: readonly string[],
  signal: AbortSignal
): Promise<EpubLocations> {
  const sections: Section[] = [];
  book.spine.each((section: Section) => {
    if (section.linear) sections.push(section);
  });
  if (sections.length === 0) throw new Error('The EPUB has no section in its reading order');
  const tocSections = tocTargets.map((target) => book.spine.get(target)?.index);
  const tocCfis: (string | null)[] = tocTargets.map(() => null);
  let step = FIRST_STEP;
  let starts: string[] = [];
  let end = '';

  for (const section of sections) {
    await whenIdle();
    signal.throwIfAborted();
    const doc = await loadSectionDocument(book, section);
    signal.throwIfAborted();
    const points = splitSection(doc, section.cfiBase!, step);
    starts = starts.concat(points.starts);
    end = points.end;
    while (starts.length > MAX_STARTS) {
      starts = starts.filter((_, index) => index % 2 === 0);
      step *= 2;
    }
    tocSections.forEach((index, entry) => {
      if (index !== section.index) return;
      const sectionStart = `epubcfi(${section.cfiBase}!/0)`;
      tocCfis[entry] = points.anchors.get(decodeFragment(tocTargets[entry])) ?? sectionStart;
    });
  }

  const offsetAtOrAfter = (cfi: string) =>
    Math.min(starts.length - 1, firstIndex(starts, (start) => compareCfi(start, cfi) >= 0));
  return { starts, end, tocOffsets: tocCfis.map((cfi) => (cfi === null ? null : offsetAtOrAfter(cfi))) };
}
