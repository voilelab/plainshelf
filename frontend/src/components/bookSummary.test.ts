// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import BookCardView from './BookCardView.vue';
import BookListView from './BookListView.vue';
import type { Book } from '@/types/book';

function book(overrides: Partial<Book>): Book {
  return { id: 'b1', title: '書名', authors: [], tags: [], folders: [], ...overrides };
}

async function render(component: typeof BookCardView | typeof BookListView, value: Book): Promise<Document> {
  const html = await renderToString(createSSRApp(component, { books: [value] }));
  return new DOMParser().parseFromString(html, 'text/html');
}

async function summaries(value: Book): Promise<{ card: string | null; list: string | null }> {
  const [card, list] = await Promise.all([render(BookCardView, value), render(BookListView, value)]);
  return {
    card: card.querySelector('.book-card-summary')?.textContent ?? null,
    list: list.querySelector('.book-list-comment')?.textContent ?? null
  };
}

describe('book summaries', () => {
  it('shows the description as words, identically in both views', async () => {
    const comment = '<h1>書名</h1>\n<p>第一段</p><ul><li>一</li><li>二</li></ul>';
    const { card, list } = await summaries(book({ comment }));

    expect(card).toBe('書名 第一段 一 二');
    expect(list).toBe(card);
  });
});
