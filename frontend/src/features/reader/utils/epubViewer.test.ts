// @vitest-environment jsdom
import { Book, type Rendition } from '@likecoin/epub-ts';
import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openEpubViewer } from './epubViewer';

type Listener = (payload: unknown) => void;

function fakeRendition(brokenSections: number[]) {
  const listeners = new Map<string, Set<Listener>>();
  const emit = (name: string, payload?: unknown) => listeners.get(name)?.forEach((listener) => listener(payload));
  let shown = 0;
  const show = (index: number) => {
    if (brokenSections.includes(index)) {
      emit('displayerror');
      return false;
    }
    shown = index;
    emit('relocated', { start: { index, cfi: `cfi-${index}`, href: `ch${index}` } });
    return true;
  };
  return {
    hooks: { content: { register: vi.fn() } },
    on: (name: string, listener: Listener) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(listener);
    },
    off: (name: string, listener: Listener) => listeners.get(name)?.delete(listener),
    display: vi.fn(async (target?: string | number) => {
      if (target === 'stale-cfi') throw new Error('No Section Found');
      if (!show(typeof target === 'number' ? target : 0)) throw new Error('missing');
      return true;
    }),
    next: async () => { show(shown + 1); },
    prev: async () => { show(shown - 1); },
    getContents: () => [],
    destroy: vi.fn()
  };
}

async function epub(options: { nav?: boolean; spine?: string } = {}): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="書 庫/content.opf"/></rootfiles></container>');
  zip.file('書 庫/content.opf', `<package xmlns="http://www.idpf.org/2007/opf"><metadata/><manifest>
    <item id="nav" href="nav/toc.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="fig" href="fig.png" media-type="image/png"/>
    ${[0, 1, 2].map((i) => `<item id="c${i}" href="text/章 ${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}
    </manifest><spine>${options.spine ?? [0, 1, 2].map((i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`);
  zip.file('書 庫/fig.png', 'png');
  zip.file('書 庫/text/章 0.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><body><img src="../fig.png"/><iframe src="http://x"/></body></html>');
  if (options.nav !== false) {
    zip.file('書 庫/nav/toc.xhtml', `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>
      <li><a href="../text/章 0.xhtml">One</a><ol><li><a href="../text/${encodeURI('章 1')}.xhtml#part">Part</a></li></ol></li></ol></nav></body></html>`);
  }
  return zip.generateAsync({ type: 'arraybuffer' });
}

const events = {
  onRelocated: vi.fn(), onDirection: vi.fn(), onSectionError: vi.fn(), onKeydown: vi.fn(),
  onInputDelivery: vi.fn(), onLink: vi.fn(), onTap: vi.fn(), onSwipe: vi.fn()
};

function useRendition(brokenSections: number[] = []) {
  const rendition = fakeRendition(brokenSections);
  vi.spyOn(Book.prototype, 'renderTo').mockReturnValue(rendition as unknown as Rendition);
  return rendition;
}

const open = async (data: ArrayBuffer, cfi: string | null = null) =>
  openEpubViewer(data, document.createElement('div'), cfi, events);

beforeEach(() => {
  vi.resetAllMocks();
  URL.createObjectURL = () => 'blob:figure';
  URL.revokeObjectURL = () => {};
});

describe('openEpubViewer', () => {
  it('resolves contents entries against the navigation file', async () => {
    const rendition = useRendition();
    const { toc, goTo } = await open(await epub());
    expect(toc).toEqual([
      { title: 'One', target: 'text/章 0.xhtml' },
      { title: 'Part', target: 'text/章 1.xhtml#part' }
    ]);
    await goTo(toc[1].target);
    expect(rendition.display).toHaveBeenLastCalledWith('text/章 1.xhtml#part');
  });

  it('opens without contents when the navigation file is missing', async () => {
    useRendition();
    expect((await open(await epub({ nav: false }))).toc).toEqual([]);
    expect(events.onRelocated).toHaveBeenCalled();
  });

  it('cleans a section after its own files are replaced', async () => {
    useRendition();
    let book!: Book;
    vi.mocked(Book.prototype.renderTo).mockImplementation(function (this: Book) {
      book = this;
      return useRendition() as unknown as Rendition;
    });
    await open(await epub());
    const html = await book.spine.get(0)!.render(book.load.bind(book));
    expect(html).toContain('blob:figure');
    expect(html).not.toContain('iframe');
  });

  it('rejects a file that is not an EPUB, and one with nothing to read', async () => {
    useRendition();
    await expect(open(new TextEncoder().encode('not a zip').buffer)).rejects.toThrow();
    await expect(open(await epub({ spine: '' }))).rejects.toThrow();
  });

  it('starts at the beginning when the saved position no longer exists', async () => {
    const rendition = useRendition();
    await open(await epub(), 'stale-cfi');
    expect(rendition.display.mock.calls.map(([target]) => target)).toEqual(['stale-cfi', undefined]);
    expect(events.onRelocated).toHaveBeenLastCalledWith({ cfi: 'cfi-0', href: 'ch0', atEnd: false, place: { section: 0, textBefore: 0 } });
    expect(events.onSectionError).not.toHaveBeenCalled();
  });

  it('reports a section it cannot show and turns past it in both directions', async () => {
    useRendition([1]);
    const viewer = await open(await epub());
    await viewer.next();
    expect(events.onSectionError).toHaveBeenCalledTimes(1);
    await viewer.next();
    expect(events.onRelocated).toHaveBeenLastCalledWith({ cfi: 'cfi-2', href: 'ch2', atEnd: false, place: { section: 2, textBefore: 0 } });
    await viewer.previous();
    await viewer.previous();
    expect(events.onRelocated).toHaveBeenLastCalledWith({ cfi: 'cfi-0', href: 'ch0', atEnd: false, place: { section: 0, textBefore: 0 } });
  });
});
