// @vitest-environment jsdom
import { effectScope, nextTick, ref, type EffectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReaderSection } from '@/types/book';
import { useBookSearch } from './useBookSearch';

class FakeHighlight {
  readonly ranges: Range[];
  priority = 0;
  constructor(...ranges: Range[]) {
    this.ranges = ranges;
  }
}

const highlights = new Map<string, FakeHighlight>();
const marked = (name: string) => highlights.get(name)?.ranges.map((range) => range.toString()) ?? [];
let scope: EffectScope;

function setup(blocks: string[]) {
  const text = blocks.join('\n\n');
  const el = document.createElement('div');
  el.innerHTML = blocks.map((block, index) => `<div data-window-index="${index}"><p>${block}</p></div>`).join('');
  document.body.replaceChildren(el);
  const bookID = ref('book-1');
  const jumpToHit = vi.fn().mockResolvedValue(undefined);
  const onClose = vi.fn();
  const search = scope.run(() => useBookSearch({
    bookID: () => bookID.value,
    sections: ref<ReaderSection[]>([{ index: 0, startOffset: 0, endOffset: text.length, title: '', text }]),
    bookFormat: ref('txt'),
    readerRef: ref(el),
    paged: () => false,
    jumpToHit,
    onClose
  }))!;
  async function find(query: string): Promise<void> {
    search.query.value = query;
    await nextTick();
    await vi.waitFor(() => expect(search.searching.value).toBe(false));
  }
  return { ...search, bookID, jumpToHit, onClose, el, find };
}

beforeEach(() => {
  scope = effectScope();
  vi.stubGlobal('Highlight', FakeHighlight);
  vi.stubGlobal('CSS', { highlights });
});

afterEach(() => {
  scope.stop();
  highlights.clear();
  vi.unstubAllGlobals();
});

describe('useBookSearch', () => {
  it('marks every hit on the page, the chosen one apart, and clears them all on close', async () => {
    const search = setup(['臺灣的貓', '台湾 cat']);
    const html = search.el.innerHTML;
    await search.find('台灣');
    expect(marked('reader-search')).toEqual([]);

    search.select(1);
    await nextTick();
    expect(marked('reader-search')).toEqual(['臺灣', '台湾']);
    expect(marked('reader-search-current')).toEqual(['台湾']);
    expect(search.el.innerHTML).toBe(html);

    search.close();
    await nextTick();
    expect(highlights.size).toBe(0);
    expect(search.onClose).toHaveBeenCalledOnce();
  });

  it('marks blocks that scroll into the window later', async () => {
    const search = setup(['cat one', 'cat two']);
    search.el.lastElementChild!.remove();
    await search.find('cat');
    search.select(1);
    await nextTick();
    expect(marked('reader-search-current')).toEqual([]);

    search.el.insertAdjacentHTML('beforeend', '<div data-window-index="1"><p>c<b>at</b> two</p></div>');
    await vi.waitFor(() => expect(marked('reader-search-current')).toEqual(['cat']));
  });

  it('keeps only the newest query', async () => {
    const search = setup(['cat', 'dog dog']);
    search.query.value = 'cat';
    await nextTick();
    await search.find('dog');
    expect(search.hits.value.map((hit) => hit.match)).toEqual(['dog', 'dog']);
  });

  it('ends the search when another book opens', async () => {
    const search = setup(['cat']);
    await search.find('cat');
    search.select(0);
    await nextTick();
    search.bookID.value = 'book-2';
    await nextTick();
    expect([search.query.value, search.hits.value, highlights.size]).toEqual(['', [], 0]);
  });

  it('selects the current hit where the browser cannot highlight', async () => {
    vi.stubGlobal('Highlight', undefined);
    const search = setup(['a cat']);
    await search.find('cat');
    search.select(0);
    await nextTick();
    expect(window.getSelection()?.toString()).toBe('cat');
    search.close();
    await nextTick();
    expect(window.getSelection()?.rangeCount).toBe(0);
  });
});
