// @vitest-environment jsdom
import { EpubCFI, type Contents } from '@likecoin/epub-ts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { foldForSearch } from '@/utils/searchFold';
import { bookOf } from '../../../../testing/epubBook';
import { createEpubHighlighter, createEpubSearch, type EpubSearchHit } from './epubSearch';

const page = (body: string) => new DOMParser().parseFromString(`<html><head></head><body>${body}</body></html>`, 'text/html');

async function find(files: Record<string, string | null>, query: string, toc: string[] = []) {
  const search = createEpubSearch(bookOf(files), toc);
  let hits: EpubSearchHit[] = [];
  await search.find(foldForSearch(query), { isStale: () => false, onHits: (found) => { hits = found; } });
  return { search, hits };
}

describe('createEpubSearch', () => {
  it('finds words split by inline tags and folds them as the text reader does', async () => {
    const body = '<p>The <b>C</b>af<i>É</i> opens.</p><p>臺<span>灣</span>的貓</p>';
    expect((await find({ 'a.xhtml': body }, 'cafe')).hits).toMatchObject([{ before: 'The ', match: 'CafÉ', after: ' opens.' }]);
    expect((await find({ 'a.xhtml': body }, '台湾')).hits).toMatchObject([{ match: '臺灣', blockIndex: 1 }]);
    expect((await find({ 'a.xhtml': body }, 'opens 臺灣')).hits).toEqual([]);
  });

  it('reads ruby base text without its annotations', async () => {
    const body = '<p>これは<ruby>漢<rp>(</rp><rt>かん</rt><rp>)</rp>字<rt>じ</rt></ruby>です</p>';
    expect((await find({ 'a.xhtml': body }, '漢字です')).hits).toHaveLength(1);
    expect((await find({ 'a.xhtml': body }, 'かん')).hits).toEqual([]);
  });

  it('groups hits by chapter, skips a broken section and points at the text', async () => {
    const two = '<h2 id="x">Two</h2><p>cat <b>c</b>at</p>';
    const { search, hits } = await find(
      { 'front.xhtml': '<p>cat</p>', 'broken.xhtml': null, 'one.xhtml': `<h1>One</h1><p>cat</p>${two}`, 'rest.xhtml': '<p>cat</p>' },
      'cat',
      ['one.xhtml', 'one.xhtml#x']
    );
    expect(hits.map(({ sectionIndex }) => sectionIndex)).toEqual([0, 1, 2, 2, 2]);
    const range = new EpubCFI((await search.cfiOf(hits[3], 'cat'))!).toRange(page(`<h1>One</h1><p>cat</p>${two}`))!;
    expect(range.startContainer.parentElement!.tagName).toBe('B');
  });

  it('stops when a newer search takes over', async () => {
    const onHits = vi.fn();
    await createEpubSearch(bookOf({ 'a.xhtml': '<p>cat</p>' }), []).find('cat', { isStale: () => true, onHits });
    expect(onHits).not.toHaveBeenCalled();
  });
});

describe('createEpubHighlighter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('marks the hits in the page shown without changing it, and clears them', async () => {
    const frame = document.body.appendChild(document.createElement('iframe'));
    const shown = frame.contentDocument!;
    shown.body.innerHTML = '<p>cat <b>c</b>at</p>';
    const highlights = new Map<string, { ranges: Range[] }>();
    Object.assign(frame.contentWindow!, {
      CSS: { highlights },
      CSSStyleSheet: class { replaceSync() {} },
      Highlight: class { ranges: Range[]; constructor(...ranges: Range[]) { this.ranges = ranges; } }
    });
    Object.assign(shown, { adoptedStyleSheets: [] });
    const before = shown.documentElement.outerHTML;
    const highlighter = createEpubHighlighter(() => [{ document: shown, sectionIndex: 0 } as unknown as Contents]);
    const { hits } = await find({ 'a.xhtml': '<p>cat <b>c</b>at</p>' }, 'cat');

    highlighter.mark(hits[1], 'cat');
    expect(highlights.get('reader-search')!.ranges.map(String)).toEqual(['cat', 'cat']);
    expect(highlights.get('reader-search-current')!.ranges[0].startContainer.parentElement!.tagName).toBe('B');
    expect(shown.documentElement.outerHTML).toBe(before);

    highlighter.mark(null, '');
    expect([...highlights.values()].flatMap(({ ranges }) => ranges)).toEqual([]);
  });
});
