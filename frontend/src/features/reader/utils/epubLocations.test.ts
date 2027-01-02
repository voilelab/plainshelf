// @vitest-environment jsdom
import { EpubCFI, type Book } from '@likecoin/epub-ts';
import { describe, expect, it } from 'vitest';
import { cfiAtOffset, computeEpubLocations, locationSections, offsetOfPlace, textBeforeCfi } from './epubLocations';

const signal = new AbortController().signal;

function bookOf(files: Record<string, string | null>): Book {
  const sections = Object.keys(files).map((href, index) => ({
    index, href, url: href, linear: true, mediaType: 'application/xhtml+xml', cfiBase: `/6/${(index + 1) * 2}`
  }));
  return {
    spine: {
      each: (visit: (section: unknown) => void) => sections.forEach(visit),
      get: (target: string) => sections.find(({ href }) => href === target.split('#')[0]) ?? null
    },
    load: async (url: string) => {
      const body = files[url];
      if (body === null) throw new Error('missing');
      return new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`,
        'application/xhtml+xml'
      );
    }
  } as unknown as Book;
}

describe('computeEpubLocations', () => {
  const long = (letter: string) => `<p>${letter.repeat(500)}</p>`;

  const shownPage = (body: string) =>
    new DOMParser().parseFromString(`<html><head></head><body>${body}</body></html>`, 'text/html');

  it('points at the same text epub-ts finds, across nested and split text', async () => {
    const body = `<h1>Title</h1>\n<div><p>${'a'.repeat(100)}<b>${'b'.repeat(100)}</b> ${'c'.repeat(100)}</p>
      <script>ignored()</script></div><p>${'d'.repeat(100)}</p>`;
    const { starts, end } = await computeEpubLocations(bookOf({ 'one.xhtml': body }), [], signal);
    const textAt = (cfi: string) => {
      const range = new EpubCFI(cfi).toRange(shownPage(body))!;
      return range.startContainer.textContent!.slice(range.startOffset);
    };
    expect(starts.map(({ cfi }) => textAt(cfi))).toEqual(['Title', 'b'.repeat(77), 'c'.repeat(50), 'd'.repeat(22)]);
    expect(textAt(end)).toBe('d');
  });

  it('follows the order of the text where CFIs do not', async () => {
    const run = (letter: string) => letter.repeat(128);
    const body = `<p>\n<b>${run('a')}</b><i>${run('b')}</i>${run('c')}<script>x()</script><u id="u">${run('d')}</u>${run('e')}</p>`;
    const locations = await computeEpubLocations(bookOf({ 'one.xhtml': body }), ['one.xhtml#u'], signal);
    const shown = shownPage(body);
    const offsets = locations.starts.map(({ cfi }) =>
      offsetOfPlace(locations, { section: 0, textBefore: textBeforeCfi(shown, cfi) })
    );
    expect(offsets).toEqual([0, 1, 2, 3, 4]);
    expect(locations.tocOffsets).toEqual([3]);
    expect(textBeforeCfi(shown, 'epubcfi(/6/2!/4/2/8)')).toBe(1 + 3 * 128);
  });

  it('places contents entries and the end of the book', async () => {
    const book = bookOf({
      'cover.xhtml': '<img src="c.png"/>',
      'one.xhtml': `${long('a')}<h2 id="part">Part</h2>${long('b')}`,
      'two.xhtml': long('c')
    });
    const locations = await computeEpubLocations(book, ['one.xhtml', 'one.xhtml#part', 'two.xhtml', 'gone.xhtml'], signal);

    locations.starts.forEach((start, offset) => {
      expect(offsetOfPlace(locations, start)).toBe(offset);
      expect(cfiAtOffset(locations, offset)).toBe(start.cfi);
    });
    expect(locations.starts[0].cfi).toBe('epubcfi(/6/2!/4)');
    expect(cfiAtOffset(locations, locations.starts.length)).toBe('epubcfi(/6/6!/4/2/1:499)');
    expect(offsetOfPlace(locations, { section: 1, textBefore: 130 })).toBe(2);
    expect(offsetOfPlace(locations, { section: 1, textBefore: 127 })).toBe(1);

    const sections = locationSections(['One', 'Part', 'Two', 'Gone'], locations);
    expect(sections.map(({ title }) => title)).toEqual(['', 'One', 'Part', 'Two']);
    expect(sections[0]).toMatchObject({ startOffset: 0, endOffset: 1 });
    expect(locations.starts[sections[3].startOffset].section).toBe(2);
    expect(sections[3].endOffset).toBe(locations.starts.length);
  });

  it('keeps a long book within its limit', async () => {
    const files = Object.fromEntries([...Array(30).keys()].map((i) => [`${i}.xhtml`, `<p>${'x'.repeat(20_000)}</p>`]));
    const { starts } = await computeEpubLocations(bookOf(files), [], signal);
    expect(starts.length).toBeGreaterThan(1000);
    expect(starts.length).toBeLessThanOrEqual(2000);
    expect(new Set(starts.map(({ section }) => section)).size).toBe(30);
  });

  it('gives no positions when a section cannot be read or the book is closed', async () => {
    await expect(computeEpubLocations(bookOf({ 'one.xhtml': long('a'), 'two.xhtml': null }), [], signal)).rejects.toThrow('missing');
    await expect(computeEpubLocations(bookOf({ 'one.xhtml': long('a') }), [], AbortSignal.abort())).rejects.toThrow();
  });
});
