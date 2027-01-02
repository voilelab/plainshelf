// @vitest-environment jsdom
import { effectScope, nextTick, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Book } from '@/types/book';
import { useSpineTiers } from './useSpineTiers';

let scope = effectScope();

function book(id: string, folder: string): Book {
  return { id, title: id, folders: [folder] } as Book;
}

function setup(books: Book[], shelfId = ref('home')) {
  scope.stop();
  scope = effectScope();
  return scope.run(() => useSpineTiers({
    active: ref(true),
    books: ref(books),
    folderMetadata: ref({}),
    shelfId
  }))!;
}

const collapsedPaths = ({ tiers }: ReturnType<typeof setup>) =>
  tiers.value.filter((tier) => tier.collapsed).map((tier) => tier.path);

beforeEach(() => window.localStorage.clear());
afterEach(() => scope.stop());

describe('useSpineTiers', () => {
  it('keeps collapsed tiers across visits, for the shelf they were collapsed on', async () => {
    const books = [book('1', 'a'), book('2', 'b')];
    setup(books).toggleTier('a');

    const shelfId = ref('home');
    const reopened = setup(books, shelfId);
    expect(collapsedPaths(reopened)).toEqual(['a']);
    expect(reopened.shownBooks.value.map(({ id }) => id)).toEqual(['2']);

    shelfId.value = 'other';
    await nextTick();
    expect(collapsedPaths(reopened)).toEqual([]);
  });

  it('collapses every tier, then expands them all', () => {
    const view = setup([book('1', 'a'), book('2', 'b')]);
    view.toggleTier('a');
    view.toggleAllTiers();
    expect(view.allCollapsed.value).toBe(true);
    expect(view.shownBooks.value).toEqual([]);

    view.toggleAllTiers();
    expect(collapsedPaths(view)).toEqual([]);
  });

  it('caps the spines of a tier but counts all of its books', () => {
    const many = Array.from({ length: 35 }, (_, i) => book(String(i), 'a'));
    const [tier] = setup(many).tiers.value;

    expect(tier.books).toHaveLength(30);
    expect(tier.total).toBe(35);
  });
});
