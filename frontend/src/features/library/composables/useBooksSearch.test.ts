// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, type EffectScope } from 'vue';
import { useBooksSearch } from './useBooksSearch';

let scope: EffectScope;

function setup(initial = '') {
  const commits: string[] = [];
  const query = ref(initial);
  const search = scope.run(() =>
    useBooksSearch(query, (value) => {
      commits.push(value);
      query.value = value;
    })
  )!;
  async function type(value: string): Promise<void> {
    search.searchInputValue.value = value;
    await nextTick();
  }
  async function navigate(value: string): Promise<void> {
    query.value = value;
    await nextTick();
  }
  return { search, commits, type, navigate };
}

beforeEach(() => {
  vi.useFakeTimers();
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

describe('debounced commit', () => {
  it('commits once, 300ms after the last keystroke', async () => {
    const { commits, type } = setup();
    for (const value of ['h', 'he', 'hel', 'hell', 'hello ']) {
      await type(value);
      vi.advanceTimersByTime(299);
    }
    expect(commits).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(commits).toEqual(['hello']);
  });

  it('drops the pending commit when cancelled or disposed', async () => {
    const { search, commits, type } = setup();
    await type('a');
    search.cancelPendingCommit();
    vi.advanceTimersByTime(1000);
    await type('ab');
    scope.stop();
    vi.advanceTimersByTime(1000);
    expect(commits).toEqual([]);
  });
});

describe('IME composition', () => {
  it('holds the commit until 300ms after composition ends', async () => {
    const { search, commits, type } = setup();
    await type('紅');
    search.onCompositionStart();
    await type('紅ㄌ');
    vi.advanceTimersByTime(1000);
    expect(commits).toEqual([]);

    await type('紅樓');
    search.onCompositionEnd();
    vi.advanceTimersByTime(299);
    expect(commits).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(commits).toEqual(['紅樓']);
  });

  it('ignores the Enter that picks a candidate', async () => {
    const { search, commits, type } = setup();
    search.onCompositionStart();
    await type('紅');
    search.onSearchEnter(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true }));
    expect(commits).toEqual([]);
  });
});

describe('immediate commit', () => {
  it('commits on Enter without a second commit from the timer', async () => {
    const { search, commits, type } = setup();
    await type('hello');
    search.onSearchEnter(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(commits).toEqual(['hello']);
    vi.advanceTimersByTime(1000);
    expect(commits).toEqual(['hello']);
  });

  it('clears the input and the committed search at once', () => {
    const { search, commits } = setup('hello');
    search.clearSearch();
    expect(search.searchInputValue.value).toBe('');
    expect(commits).toEqual(['']);
  });
});

describe('navigation that changes the search', () => {
  it('shows the search from the URL without committing it again', async () => {
    const { search, commits, navigate } = setup();
    await navigate('zzzz');
    expect(search.searchInputValue.value).toBe('zzzz');
    vi.advanceTimersByTime(1000);
    expect(commits).toEqual([]);
  });

  it('replaces input that was not committed yet', async () => {
    const { search, commits, type, navigate } = setup('old');
    await type('older');
    await navigate('new');
    vi.advanceTimersByTime(1000);
    expect(search.searchInputValue.value).toBe('new');
    expect(commits).toEqual([]);
  });

  it('keeps a trailing space after its own commit', async () => {
    const { search, type } = setup();
    await type('hello ');
    vi.advanceTimersByTime(300);
    await nextTick();
    expect(search.searchInputValue.value).toBe('hello ');
  });

  it('keeps typing that outran its own commit', async () => {
    const { search, commits, type } = setup();
    await type('hel');
    vi.advanceTimersByTime(300);
    await type('hello');
    expect(search.searchInputValue.value).toBe('hello');
    vi.advanceTimersByTime(300);
    expect(commits).toEqual(['hel', 'hello']);
  });
});
