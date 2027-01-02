import { Book, type Contents, type NavItem, type Packaging, type Section } from '@likecoin/epub-ts';
import type { PageDirection } from '@/types/source';
import { createEpubHighlighter, createEpubSearch, type EpubSearch, type EpubSearchHit } from './epubSearch';
import { computeEpubLocations, textBeforeCfi, type EpubLocations } from './epubLocations';
import type { EpubPlace } from '@/storage/epubLocations';
import { cleanSectionHtml, deliversEventsToParent, disableUnhandledLinks, ensureHead } from './epubMarkup';
import { listenToSectionInput, type EpubPageInput } from './epubPageInput';

export interface EpubTocEntry {
  title: string;
  target: string;
}

export interface EpubPosition {
  cfi: string;
  href: string;
  atEnd: boolean;
  place: EpubPlace;
}

interface EpubViewerEvents extends EpubPageInput {
  onRelocated(position: EpubPosition): void;
  onLink(): void;
  onDirection(direction: PageDirection): void;
  onSectionError(): void;
  onKeydown(event: KeyboardEvent): void;
  onInputDelivery(delivered: boolean): void;
}

export interface EpubViewer {
  toc: EpubTocEntry[];
  next(): Promise<void>;
  previous(): Promise<void>;
  goTo(target: string): Promise<void>;
  refit(): void;
  locate(signal: AbortSignal): Promise<EpubLocations>;
  search: EpubSearch;
  mark(hit: EpubSearchHit | null, foldedQuery: string): void;
  destroy(): void;
}

function openWithoutBrokenNavigation(book: Book): void {
  const loadNavigation = book.loadNavigation.bind(book);
  book.loadNavigation = (packaging) =>
    loadNavigation(packaging).catch(() =>
      loadNavigation({ navPath: '', ncxPath: '' } as Packaging)
    );
}

function cleanSectionsAfterReplacements(book: Book): void {
  const { serialize } = book.spine.hooks;
  const replacements = [...serialize.list()];
  serialize.clear();
  serialize.register(async (output: string, section: Section) => {
    await Promise.all(replacements.map((replace) => replace(output, section)));
    section.output = cleanSectionHtml(section.output!);
  });
}

function decodePath(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

function flattenToc(book: Book): EpubTocEntry[] {
  const { navPath, ncxPath } = book.packaging;
  const navUrl = new URL(book.resolve(navPath || ncxPath), 'http://epub.invalid');
  const flatten = (items: NavItem[]): EpubTocEntry[] =>
    items.flatMap((item) => {
      const children = flatten(item.subitems ?? []);
      if (!item.href) return children;
      if (!URL.canParse(item.href, navUrl)) return children;
      const { pathname, hash } = new URL(item.href, navUrl);
      return [{ title: item.label.trim(), target: book.path!.relative(decodePath(pathname)) + hash }, ...children];
    });
  return flatten(book.navigation.toc);
}

export async function openEpubViewer(
  data: ArrayBuffer,
  element: HTMLElement,
  savedCfi: string | null,
  events: EpubViewerEvents
): Promise<EpubViewer> {
  const book = new Book();
  openWithoutBrokenNavigation(book);
  book.spine.hooks.content.list().unshift(ensureHead);

  try {
    await book.open(data);
    await book.opened;
    await book.replacementsReady;
    cleanSectionsAfterReplacements(book);

    const direction = book.packaging.metadata.direction === 'rtl' ? 'rtl' : 'ltr';
    book.packaging.metadata.direction = direction;
    const rendition = book.renderTo(element, { width: '100%', height: '100%' });
    rendition.hooks.content.register((contents: Contents) => {
      disableUnhandledLinks(contents.document);
      events.onInputDelivery(deliversEventsToParent(contents.document));
      contents.on('linkClicked', () => events.onLink());
      listenToSectionInput(contents.document, events);
      events.onDirection(contents.writingMode() === 'vertical-rl' ? 'rtl' : direction);
    });
    const shownPages = () => [rendition.getContents()].flat();
    const highlighter = createEpubHighlighter(shownPages);
    let shownIndex = 0;
    let failedIndex: number | null = null;
    rendition.on('relocated', ({ start, atEnd }) => {
      shownIndex = start.index;
      failedIndex = null;
      const shown = shownPages().find(({ sectionIndex }) => sectionIndex === start.index);
      const textBefore = shown ? textBeforeCfi(shown.document, start.cfi) : 0;
      events.onRelocated({
        cfi: start.cfi,
        href: decodePath(start.href),
        atEnd: atEnd === true,
        place: { section: start.index, textBefore }
      });
    });
    rendition.on('relocated', () => highlighter.paint());
    rendition.on('keydown', (event: KeyboardEvent) => events.onKeydown(event));

    async function showSection(target?: string | number): Promise<void> {
      const section = book.spine.get(target);
      try {
        await rendition.display(target);
      } catch {
        failedIndex = section?.index ?? failedIndex;
        events.onSectionError();
      }
    }

    async function turn(step: 1 | -1): Promise<void> {
      if (failedIndex !== null) {
        if (book.spine.get(failedIndex + step)) await showSection(failedIndex + step);
        return;
      }
      let failed = false;
      const onError = () => { failed = true; };
      rendition.on('displayerror', onError);
      await (step === 1 ? rendition.next() : rendition.prev());
      rendition.off('displayerror', onError);
      if (!failed) return;
      failedIndex = shownIndex + step;
      events.onSectionError();
    }

    if (!book.spine.first()) throw new Error('The EPUB has no readable section');
    if (!savedCfi || !(await rendition.display(savedCfi).catch(() => undefined))) await showSection();

    const toc = flattenToc(book);
    const tocTargets = toc.map(({ target }) => target);
    return {
      toc,
      next: () => turn(1),
      previous: () => turn(-1),
      goTo: showSection,
      refit: () => rendition.resize(),
      locate: (signal) => computeEpubLocations(book, tocTargets, signal),
      search: createEpubSearch(book, tocTargets),
      mark: highlighter.mark,
      destroy: () => book.destroy()
    };
  } catch (err) {
    book.destroy();
    throw err;
  }
}
