// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { ReaderSection } from '@/types/book';
import { buildMarkdownH2Sections } from '@/utils/markdownChapters';
import { foldForSearch } from '@/utils/searchFold';
import { MAX_SEARCH_HITS, searchSections, type SearchHit } from './bookTextSearch';

function single(text: string): ReaderSection[] {
  return [{ index: 0, startOffset: 0, endOffset: text.length, title: '', text }];
}

async function search(sections: ReaderSection[], format: string, query: string): Promise<SearchHit[]> {
  let found: SearchHit[] = [];
  await searchSections(sections, format, foldForSearch(query), {
    isStale: () => false,
    onHits: (hits) => { found = hits; }
  });
  return found;
}

describe('searchSections', () => {
  it('finds either script, any case and any width, and quotes the book as written', async () => {
    const [hit, ...rest] = await search(single('從前有一座臺灣的ＡＢＣ書店。'), 'txt', '台湾的abc');
    expect(rest).toEqual([]);
    expect(hit).toMatchObject({ before: '從前有一座', match: '臺灣的ＡＢＣ', after: '書店。' });
  });

  it('names the chapter, block and occurrence of each hit', async () => {
    const source = '## One\n\ncat\n\n## Two\n\na cat and a Cat';
    const hits = await search(buildMarkdownH2Sections(source), 'md', 'cat');
    expect(hits.map(({ sectionIndex, blockIndex, occurrence }) => [sectionIndex, blockIndex, occurrence])).toEqual([
      [0, 0, 0], [1, 0, 0], [1, 0, 1]
    ]);
    expect(hits[1].offset).toBeGreaterThan(source.indexOf('## Two'));
    expect(hits[2].offset).toBeLessThan(source.length);
  });

  it('matches across Markdown markup but not the markup itself', async () => {
    const sections = single('He said **hel**lo &amp; `left`.\n\n<b class="secret">raw</b>');
    expect((await search(sections, 'md', 'hello & left')).map((hit) => hit.match)).toEqual(['hello & left']);
    expect(await search(sections, 'md', '**')).toEqual([]);
    expect(await search(sections, 'md', 'secret')).toEqual([]);
  });

  it('keeps words apart that raw HTML puts on separate lines', async () => {
    const sections = single('hello<br>world\n\n<div><p>left</p><p>right</p></div>');
    expect(await search(sections, 'md', 'hello world')).toHaveLength(1);
    expect(await search(sections, 'md', 'left right')).toHaveLength(1);
    expect(await search(sections, 'md', 'helloworld')).toEqual([]);
  });

  it.each(['txt', 'md'])('matches words split over a CRLF line break in %s', async (format) => {
    const hits = await search(single('first line\r\nsecond line\r\n\r\nthird'), format, 'line second');
    expect(hits.map((hit) => hit.match)).toEqual(['line second']);
  });

  it('stops at the limit', async () => {
    expect(await search(single('a '.repeat(MAX_SEARCH_HITS * 2)), 'txt', 'a')).toHaveLength(MAX_SEARCH_HITS);
  });

  it('yields while searching a long book and stops once stale', async () => {
    const long = single(Array.from({ length: 20_000 }, (_, i) => `第${i}段，臺灣的書店在下雨天特別安靜。`).join('\n\n'));
    let stale = false;
    let reports = 0;
    const searching = searchSections(long, 'txt', foldForSearch('不存在'), {
      isStale: () => stale,
      onHits: () => {
        reports += 1;
        stale = true;
      }
    });
    await searching;
    expect(reports).toBe(1);
  });
});
