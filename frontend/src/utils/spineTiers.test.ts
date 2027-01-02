import { describe, expect, it } from 'vitest';
import type { Book } from '@/types/book';
import { groupBooksByFolder } from './spineTiers';

function book(id: string, folders?: string[]): Book {
  return { id, title: id, folders } as Book;
}

function tiers(books: Book[], metadata = {}): Array<[string, string[]]> {
  return groupBooksByFolder(books, metadata).map(({ path, books: items }) => [path, items.map(({ id }) => id)]);
}

describe('groupBooksByFolder', () => {
  it('gives every folder that holds books its own tier, after the books without one', () => {
    expect(tiers([
      book('poem', ['zh', 'poetry']),
      book('loose'),
      book('novel', ['zh', 'novels']),
      book('essay', ['zh']),
      book('poem-2', ['zh', 'poetry'])
    ])).toEqual([
      ['/', ['loose']],
      ['zh', ['essay']],
      ['zh/novels', ['novel']],
      ['zh/poetry', ['poem', 'poem-2']]
    ]);
  });

  it('follows the folder order the sidebar was given, parents without books included', () => {
    const order = { b: { sort_key: 1, version: '1' }, a: { sort_key: 2, version: '1' } };
    expect(tiers([book('1', ['a', 'x']), book('2', ['b', 'y'])], order).map(([path]) => path)).toEqual(['b/y', 'a/x']);
  });

  it('has no tier when nothing is left to show', () => {
    expect(tiers([])).toEqual([]);
  });
});
