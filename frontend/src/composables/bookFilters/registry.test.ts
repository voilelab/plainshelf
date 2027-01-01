import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { Book } from '@/types/book';

const counts = ref<Map<string, number | undefined>>(new Map());
const ready = ref(false);
const load = vi.fn();

vi.mock('@/composables/useCharCountIndex', () => ({
  useCharCountIndex: () => ({ counts, ready, load })
}));

const {
  charCountFilter,
  authorFilter,
  coverFilter,
  languageFilter,
  seriesFilter,
  tagsFilter
} = await import('./registry');

function book(id: string, charCount?: number): Book {
  return { id, title: id, authors: [], tags: [], folders: [], char_count: charCount };
}

function metaBook(overrides: Partial<Book> = {}): Book {
  return { id: 'b', title: 'b', authors: [], tags: [], folders: [], ...overrides };
}

describe('charCountFilter dependency', () => {
  it('augments a listing-omitted count from the loaded index so the predicate can decide it', () => {
    counts.value = new Map([['indexed', 500]]);
    ready.value = true;
    const dep = charCountFilter.createDependency!();
    const range = { min: 100, max: 900 };

    const listed = book('indexed');
    expect(charCountFilter.predicate(listed, range)).toBe(false);
    expect(charCountFilter.predicate(dep.augment(listed), range)).toBe(true);
  });

  it('leaves a book that already carries its own count untouched', () => {
    counts.value = new Map([['b', 999]]);
    const dep = charCountFilter.createDependency!();
    const withCount = book('b', 250);
    expect(dep.augment(withCount)).toBe(withCount);
  });

  it('counts only books whose count is unknown once the index is ready', () => {
    counts.value = new Map([['known', 300]]);
    ready.value = true;
    const dep = charCountFilter.createDependency!();
    const books = [book('known'), book('missing'), book('listed', 42)];

    expect(dep.unknownCount(books, { min: 100 })).toBe(1);
    expect(dep.unknownCount(books, {})).toBe(0);
  });
});

describe('metadata field filters', () => {
  it('round-trips its URL token through parse and serialize', () => {
    for (const token of ['none', 'has', 'eq:魯迅'] as const) {
      const value = authorFilter.parse({ author: token });
      expect(value).toBeDefined();
      expect(authorFilter.serialize(value)).toEqual({ author: token });
    }
    const garbage = authorFilter.parse({ author: 'wat' });
    expect(garbage).toBeUndefined();
    expect(authorFilter.isActive(garbage)).toBe(false);
  });

  it('decides author by none/has/eq over the trimmed authors array', () => {
    const none = authorFilter.parse({ author: 'none' });
    const has = authorFilter.parse({ author: 'has' });
    const eq = authorFilter.parse({ author: 'eq:魯迅' });

    expect(authorFilter.predicate(metaBook({ authors: [] }), none)).toBe(true);
    expect(authorFilter.predicate(metaBook({ authors: ['  '] }), none)).toBe(true);
    expect(authorFilter.predicate(metaBook({ authors: ['魯迅'] }), none)).toBe(false);

    expect(authorFilter.predicate(metaBook({ authors: ['魯迅'] }), has)).toBe(true);
    expect(authorFilter.predicate(metaBook({ authors: [] }), has)).toBe(false);

    expect(authorFilter.predicate(metaBook({ authors: ['魯迅', '周樹人'] }), eq)).toBe(true);
    expect(authorFilter.predicate(metaBook({ authors: ['周作人'] }), eq)).toBe(false);
  });

  it('decides language by none/has/eq', () => {
    expect(languageFilter.predicate(metaBook({ language: '' }), languageFilter.parse({ language: 'none' }))).toBe(true);
    expect(languageFilter.predicate(metaBook({}), languageFilter.parse({ language: 'none' }))).toBe(true);
    expect(languageFilter.predicate(metaBook({ language: 'zh' }), languageFilter.parse({ language: 'has' }))).toBe(true);
    expect(languageFilter.predicate(metaBook({ language: 'zh' }), languageFilter.parse({ language: 'eq:zh' }))).toBe(true);
    expect(languageFilter.predicate(metaBook({ language: 'en' }), languageFilter.parse({ language: 'eq:zh' }))).toBe(false);
  });

  it('decides cover by the cover filename, ignoring a derived cover_url', () => {
    const none = coverFilter.parse({ cover: 'none' });
    const has = coverFilter.parse({ cover: 'has' });

    expect(coverFilter.predicate(metaBook({ cover: '' }), none)).toBe(true);
    expect(coverFilter.predicate(metaBook({ cover: 'cover.jpg' }), none)).toBe(false);
    expect(
      coverFilter.predicate(metaBook({ cover: '', cover_url: 'https://example/cover' }), none)
    ).toBe(true);
    expect(coverFilter.predicate(metaBook({ cover: 'cover.jpg' }), has)).toBe(true);
  });

  it('ANDs repeated tag values and defaults the operator to all', () => {
    const value = tagsFilter.parse({ tags: ['eq:待整理', 'eq:科幻'] });
    expect(value.op).toBe('all');
    expect(value.values).toHaveLength(2);
    expect(tagsFilter.isActive(value)).toBe(true);
    expect(tagsFilter.serialize(value)).toEqual({
      tags: ['eq:待整理', 'eq:科幻'],
      tagsOp: 'all'
    });

    expect(tagsFilter.predicate(metaBook({ tags: ['待整理', '科幻', '長篇'] }), value)).toBe(true);
    expect(tagsFilter.predicate(metaBook({ tags: ['待整理'] }), value)).toBe(false);

    const none = tagsFilter.parse({ tags: 'none' });
    expect(tagsFilter.predicate(metaBook({ tags: [] }), none)).toBe(true);
    expect(tagsFilter.predicate(metaBook({ tags: ['待整理'] }), none)).toBe(false);
  });

  it('decides series by none/has/eq over the trimmed series name', () => {
    const saga = metaBook({ series: { name: ' Saga ', index: 2 } });
    const blank = metaBook({ series: { name: '  ', index: 1 } });
    const unset = metaBook();
    const none = seriesFilter.parse({ series: 'none' });
    const has = seriesFilter.parse({ series: 'has' });
    const eq = seriesFilter.parse({ series: 'eq:Saga' });

    expect([saga, blank, unset].map((b) => seriesFilter.predicate(b, none))).toEqual([false, true, true]);
    expect([saga, blank, unset].map((b) => seriesFilter.predicate(b, has))).toEqual([true, false, false]);
    expect([saga, blank, unset].map((b) => seriesFilter.predicate(b, eq))).toEqual([true, false, false]);
    expect(seriesFilter.predicate(saga, seriesFilter.parse({ series: 'eq:Missing' }))).toBe(false);
    expect(seriesFilter.serialize(has)).toEqual({ series: 'has' });
  });

  it('leaves every book in when no series is chosen', () => {
    const value = seriesFilter.parse({});
    expect(seriesFilter.isActive(value)).toBe(false);
    expect(seriesFilter.predicate(metaBook(), value)).toBe(true);
    expect(seriesFilter.predicate(metaBook({ series: { name: 'Saga', index: 1 } }), value)).toBe(true);
  });
});
