// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';

const mocks = vi.hoisted(() => ({
  getBook: vi.fn(),
  getBookContent: vi.fn(),
  getSource: vi.fn(),
  getSourceContent: vi.fn(),
  getSourcePages: vi.fn(),
  getSourceAsset: vi.fn(),
  openPdfDocument: vi.fn(),
  getReadProgress: vi.fn(),
  addReadHistory: vi.fn(),
  saveReadProgress: vi.fn()
}));

vi.mock('@/providers', () => ({
  getBookshelfProvider: () => mocks,
  bookshelfWriter: vi.fn()
}));

vi.mock('@/utils/pdfDocument', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/utils/pdfDocument')>(),
  openPdfDocument: mocks.openPdfDocument
}));

import { useReader } from './useReader';
import { rememberedPdfPageCount } from '@/utils/pdfPageCounts';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function settle(): Promise<void> {
  return new Promise((done) => setTimeout(done)).then(() => new Promise((done) => setTimeout(done)));
}

describe('useReader source consistency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format: 'txt', current_source: 'source-1' });
    mocks.getBookContent.mockResolvedValue({ content: 'content from a different current source' });
    mocks.getSource.mockResolvedValue({ id: 'source-1', schema_version: 1, format: 'md' });
    mocks.getSourceContent.mockResolvedValue('## Source one\nBody');
    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, percent: 0 });
    mocks.addReadHistory.mockResolvedValue(undefined);
    mocks.saveReadProgress.mockResolvedValue(undefined);
  });

  it('loads content by the source ID used for metadata and asset scope', async () => {
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    expect(mocks.getSourceContent).toHaveBeenCalledWith('book-1', 'source-1');
    expect(mocks.getBookContent).not.toHaveBeenCalled();
    expect(reader.currentSourceId.value).toBe('source-1');
    expect(reader.content.value).toBe('## Source one\nBody');
    expect(reader.sections.value.map((section) => section.title)).toEqual(['Source one']);
  });

  it('builds no text sections from an epub source, whose source.txt only names the file', async () => {
    mocks.getSource.mockResolvedValue({ id: 'source-1', schema_version: 1, format: 'epub' });
    mocks.getSourceContent.mockResolvedValue('paper.epub\n');

    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    expect(reader.bookFormat.value).toBe('epub');
    expect(reader.content.value).toBe('');
    expect(reader.sections.value).toEqual([]);
    expect(mocks.getSourcePages).not.toHaveBeenCalled();
    expect(reader.error.value).toBe('');
  });

  it.each([
    ['file', 0],
    ['md', 1]
  ])('records a %s book in the read history %i times', async (format, times) => {
    mocks.getSource.mockResolvedValue({ id: 'source-1', schema_version: 1, format });

    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    expect(reader.bookFormat.value).toBe(format);
    expect(mocks.addReadHistory).toHaveBeenCalledTimes(times);
  });

  it('falls back to the book content when the current source is gone', async () => {
    mocks.getSourceContent.mockRejectedValue(new Error('source not found'));
    mocks.getSource.mockRejectedValue(new Error('source not found'));

    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    expect(mocks.getBookContent).toHaveBeenCalledWith('book-1');
    expect(reader.content.value).toBe('content from a different current source');
    expect(reader.error.value).toBe('');
  });
});

describe('useReader section navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format: 'md', current_source: 'source-1' });
    mocks.getSource.mockResolvedValue({ id: 'source-1', format: 'md' });
    mocks.getSourceContent.mockResolvedValue('## One\nBody\n## Two\nMore');
    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, percent: 0 });
    mocks.addReadHistory.mockResolvedValue(undefined);
    mocks.saveReadProgress.mockResolvedValue(undefined);
  });

  it('opens the requested chapter and its offset', async () => {
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    await reader.goToSection(1);

    expect(reader.currentSectionIndex.value).toBe(1);
    expect(reader.progress.value?.char_offset).toBe('## One\nBody\n'.length);
  });

  it('clamps an out-of-range index to the nearest chapter', async () => {
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    await reader.goToSection(99);
    expect(reader.currentSectionIndex.value).toBe(1);

    await reader.goToSection(-4);
    expect(reader.currentSectionIndex.value).toBe(0);
    expect(reader.progress.value?.char_offset).toBe(0);
  });

  it('opens the previous chapter at its last offset', async () => {
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    await reader.goToSection(1);

    await reader.goPrevSectionEnd();

    expect(reader.currentSectionIndex.value).toBe(0);
    expect(reader.progress.value?.char_offset).toBe('## One\nBody\n'.length - 1);
  });

  it('stays put when there is no previous chapter', async () => {
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    await reader.goPrevSectionEnd();

    expect(reader.currentSectionIndex.value).toBe(0);
    expect(reader.progress.value?.char_offset).toBe(0);
  });

  it('saves the end of the book when marked finished', async () => {
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    expect(reader.book.value?.id).toBe('book-1');

    await reader.markFinished();

    const total = '## One\nBody\n## Two\nMore'.length;
    expect(reader.progress.value).toMatchObject({ char_offset: total, percent: 100 });
    expect(mocks.saveReadProgress).toHaveBeenLastCalledWith('book-1', expect.objectContaining({ char_offset: total }));
  });
});

describe('useReader jumps', () => {
  const content = '## One\nBody\n## Two\nMore\n## Three\nLast';
  const inTwo = content.indexOf('More') + 1;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format: 'md', current_source: 'source-1' });
    mocks.getSource.mockResolvedValue({ id: 'source-1', format: 'md' });
    mocks.getSourceContent.mockResolvedValue(content);
    mocks.getReadProgress.mockResolvedValue({ char_offset: inTwo, percent: 0 });
    mocks.addReadHistory.mockResolvedValue(undefined);
    mocks.saveReadProgress.mockResolvedValue(undefined);
  });

  async function open() {
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    const place = () => [reader.currentSectionIndex.value, reader.progress.value?.char_offset];
    return { reader, place };
  }

  it('returns across chapters to the exact place left by the progress bar', async () => {
    const { reader, place } = await open();

    await reader.jumpToOffset(3);
    expect(place()).toEqual([0, 3]);
    await reader.jumpBack();
    expect(place()).toEqual([1, inTwo]);
    await reader.jumpForward();
    expect(place()).toEqual([0, 3]);
  });

  it('returns from a chapter picked in the list', async () => {
    const { reader, place } = await open();

    await reader.jumpToSection(2);
    expect(place()).toEqual([2, content.indexOf('## Three')]);
    expect(mocks.saveReadProgress).toHaveBeenLastCalledWith('book-1', {
      char_offset: content.indexOf('## Three'),
      at: expect.anything()
    });
    await reader.jumpBack();
    expect(place()).toEqual([1, inTwo]);
  });

  it('returns past every search hit at once, until the search ends', async () => {
    const { reader, place } = await open();
    const hit = (sectionIndex: number, heading: string) => ({ sectionIndex, offset: content.indexOf(heading) });

    await reader.jumpToSearchHit(hit(0, '## One'), () => null);
    await reader.jumpToSearchHit(hit(2, '## Three'), () => null);
    expect(place()).toEqual([2, content.indexOf('## Three')]);
    await reader.jumpBack();
    expect(place()).toEqual([1, inTwo]);

    await reader.jumpToSearchHit(hit(2, '## Three'), () => null);
    reader.endSearchJumps();
    await reader.jumpToSearchHit(hit(0, '## One'), () => null);
    await reader.jumpBack();
    expect(place()).toEqual([2, content.indexOf('## Three')]);
  });

  it('clamps a jump past the end into the last chapter', async () => {
    const { reader, place } = await open();
    await reader.jumpToOffset(content.length + 50);
    expect(place()).toEqual([2, content.length]);
  });

  it('records nothing for stepping between chapters', async () => {
    const { reader } = await open();
    await reader.goNextSection();
    await reader.goPrevSection();
    await reader.goPrevSectionEnd();
    expect(reader.canJumpBack.value).toBe(false);
  });

  it('forgets the jumps when a book is loaded', async () => {
    const { reader, place } = await open();
    await reader.jumpToOffset(3);
    await reader.jumpBack();
    await reader.jumpToSection(0);
    expect(reader.canJumpBack.value).toBe(true);

    await reader.fetchReaderData();

    expect(reader.canJumpBack.value).toBe(false);
    const before = place();
    await reader.jumpBack();
    expect(place()).toEqual(before);
  });
});

describe('useReader overlapping fetches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBookContent.mockImplementation((bookID: string) =>
      Promise.resolve({ content: `content of ${bookID}` })
    );
    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, percent: 0 });
    mocks.addReadHistory.mockResolvedValue(undefined);
    mocks.saveReadProgress.mockResolvedValue(undefined);
  });

  it('keeps the newer book when an older fetch settles later', async () => {
    const olderProgress = deferred<{ char_offset: number; percent: number }>();
    mocks.getBook.mockImplementation((bookID: string) =>
      Promise.resolve({
        id: bookID,
        title: bookID === 'book-1' ? 'Older' : 'Newer',
        format: 'txt',
        current_source: ''
      })
    );
    mocks.getReadProgress.mockImplementation((bookID: string) =>
      bookID === 'book-1' ? olderProgress.promise : Promise.resolve({ char_offset: 0, percent: 0 })
    );

    let requested = 'book-1';
    const reader = useReader(() => requested);

    const older = reader.fetchReaderData();
    await vi.waitFor(() => expect(mocks.getReadProgress).toHaveBeenCalledWith('book-1'));

    requested = 'book-2';
    await reader.fetchReaderData();
    expect(reader.title.value).toBe('Newer');

    olderProgress.resolve({ char_offset: 0, percent: 0 });
    await older;

    expect(reader.title.value).toBe('Newer');
    expect(reader.content.value).toBe('content of book-2');
    expect(reader.loading.value).toBe(false);
    expect(reader.error.value).toBe('');
  });

  it('persists the previous book before taking the next book baseline', async () => {
    mocks.getBook.mockImplementation((bookID: string) =>
      Promise.resolve({ id: bookID, title: bookID, format: 'md', current_source: '' })
    );
    mocks.getBookContent.mockResolvedValue({ content: '## One\nBody\n## Two\nMore' });

    let requested = 'book-1';
    const reader = useReader(() => requested);
    await reader.fetchReaderData();

    const save = deferred<void>();
    mocks.saveReadProgress.mockReturnValueOnce(save.promise);
    await reader.goToSection(1);

    requested = 'book-2';
    const next = reader.fetchReaderData();
    await settle();

    expect(mocks.saveReadProgress).toHaveBeenCalledWith('book-1', expect.objectContaining({
      char_offset: '## One\nBody\n'.length
    }));
    expect(mocks.getBook).not.toHaveBeenCalledWith('book-2');

    save.resolve();
    await next;
    expect(mocks.getBook).toHaveBeenCalledWith('book-2');
  });
});

describe('useReader tolerated failures', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format: 'txt', current_source: 'source-1' });
    mocks.getBookContent.mockResolvedValue({ content: 'book content' });
    mocks.getSource.mockResolvedValue({ id: 'source-1', schema_version: 1, format: 'md' });
    mocks.getSourceContent.mockResolvedValue('## Source one\nBody');
    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, percent: 0 });
    mocks.addReadHistory.mockResolvedValue(undefined);
    mocks.saveReadProgress.mockResolvedValue(undefined);
  });

  it('opens the book when the read history cannot be recorded', async () => {
    mocks.addReadHistory.mockRejectedValue(new Error('history is full'));

    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    expect(reader.content.value).toBe('## Source one\nBody');
    expect(reader.error.value).toBe('');
    expect(reader.loading.value).toBe(false);
  });

  it('falls back to the book format when the source metadata is unreadable', async () => {
    mocks.getSource.mockRejectedValue(new Error('meta.json is gone'));

    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    expect(reader.bookFormat.value).toBe('txt');
    expect(reader.sections.value).toHaveLength(1);
    expect(reader.error.value).toBe('');
  });

  it('asks only for the book content when the book names no current source', async () => {
    mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format: 'txt' });

    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    expect(mocks.getSourceContent).not.toHaveBeenCalled();
    expect(mocks.getSource).not.toHaveBeenCalled();
    expect(reader.currentSourceId.value).toBe('');
    expect(reader.content.value).toBe('book content');
  });

  it('clears the previous title when the next book cannot be read', async () => {
    let requested = 'book-1';
    const reader = useReader(() => requested);
    await reader.fetchReaderData();
    expect(reader.title.value).toBe('Book');

    requested = 'book-2';
    mocks.getBook.mockRejectedValue(new Error('book not found'));
    await reader.fetchReaderData();

    expect(reader.title.value).toBe('');
  });

  it('reports the failure when the book itself cannot be read', async () => {
    mocks.getBook.mockRejectedValue(new Error('shelf is initializing'));

    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    expect(reader.error.value).toBe('shelf is initializing');
    expect(reader.loading.value).toBe(false);
  });
});

describe('useReader chapter boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format: 'md', current_source: '' });
    mocks.getBookContent.mockResolvedValue({ content: '## One\nBody\n## Two\nMore' });
    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, percent: 0 });
    mocks.addReadHistory.mockResolvedValue(undefined);
    mocks.saveReadProgress.mockResolvedValue(undefined);
  });

  it('opens the nearest chapter when asked to step past either end', async () => {
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    await reader.goPrevSection();
    expect(reader.currentSectionIndex.value).toBe(0);

    await reader.goToSection(1);
    await reader.goNextSection();
    expect(reader.currentSectionIndex.value).toBe(1);
  });

  it('restores a position at the very end into the last chapter', async () => {
    const content = '## One\nBody\n## Two\nMore';
    mocks.getReadProgress.mockResolvedValue({ char_offset: content.length, percent: 100 });

    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();

    expect(reader.currentSectionIndex.value).toBe(1);
    expect(reader.progress.value?.char_offset).toBe(content.length);
  });
});


describe('useReader comics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBook.mockResolvedValue({ id: 'comic', title: 'Comic', format: 'images', current_source: 'pages' });
    mocks.getSource.mockResolvedValue({ id: 'pages', format: 'images', page_direction: 'rtl' });
    mocks.getSourceContent.mockResolvedValue('long-random-name.jpg\nmissing.png\nlast.webp\n');
    mocks.getSourcePages.mockResolvedValue({ pages: [
      { name: 'long-random-name.jpg', missing: false },
      { name: 'missing.png', missing: true },
      { name: 'last.webp', missing: false }
    ], unlisted: ['unused.png'] });
    mocks.getReadProgress.mockResolvedValue({ char_offset: 1, percent: 99 });
    mocks.addReadHistory.mockResolvedValue(undefined);
    mocks.saveReadProgress.mockResolvedValue(undefined);
  });

  it('keeps the ttb direction of a comic', async () => {
    mocks.getSource.mockResolvedValue({ id: 'pages', format: 'images', page_direction: 'ttb' });
    const reader = useReader(() => 'comic');
    await reader.fetchReaderData();
    expect(reader.error.value).toBeFalsy();
    expect(reader.pageDirection.value).toBe('ttb');
    expect(reader.currentSectionIndex.value).toBe(1);
  });

  it('records a page reached by scrolling and leaves the save to the next flush', async () => {
    const reader = useReader(() => 'comic');
    await reader.fetchReaderData();
    reader.reachPage(2);
    expect(reader.currentSectionIndex.value).toBe(2);
    expect(reader.progress.value).toEqual({ char_offset: 2, percent: 100 });
    await Promise.resolve();
    expect(mocks.saveReadProgress).not.toHaveBeenCalled();
    await reader.flushReadingProgress();
    expect(mocks.saveReadProgress).toHaveBeenLastCalledWith('comic', expect.objectContaining({ char_offset: 2 }));
  });

  it('records the first page of a comic that has no record yet', async () => {
    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, unread: true });
    const reader = useReader(() => 'comic');
    await reader.fetchReaderData();
    await reader.flushReadingProgress();
    expect(mocks.saveReadProgress).toHaveBeenCalledExactlyOnceWith('comic', expect.objectContaining({ char_offset: 0 }));
  });

  it('restores and saves page indices, includes missing pages and reaches 100% on the last page', async () => {
    const reader = useReader(() => 'comic');
    await reader.fetchReaderData();
    expect(mocks.getSourcePages).toHaveBeenCalledWith('comic', 'pages');
    expect(reader.pageDirection.value).toBe('rtl');
    expect(reader.sections.value).toHaveLength(3);
    expect(reader.currentSectionIndex.value).toBe(1);
    expect(reader.progress.value).toEqual({ char_offset: 1, percent: 67 });
    reader.onScroll();
    expect(reader.progress.value?.char_offset).toBe(1);
    await reader.goNextSection();
    await reader.flushReadingProgress();
    expect(reader.progress.value).toMatchObject({ char_offset: 2, percent: 100 });
    expect(mocks.saveReadProgress).toHaveBeenLastCalledWith('comic', expect.objectContaining({ char_offset: 2 }));
    await reader.goNextSection();
    expect(reader.currentSectionIndex.value).toBe(2);
    await reader.goToSection(0);
    expect(reader.progress.value?.percent).toBe(33);
  });

  it('clamps stale indices and handles empty and single-page comics', async () => {
    mocks.getReadProgress.mockResolvedValue({ char_offset: 100 });
    const reader = useReader(() => 'comic');
    await reader.fetchReaderData();
    expect(reader.currentSectionIndex.value).toBe(2);
    mocks.getSourcePages.mockResolvedValue({ pages: [{ name: 'one.png', missing: false }], unlisted: [] });
    await reader.fetchReaderData();
    expect(reader.progress.value).toMatchObject({ char_offset: 0, percent: 100 });
    mocks.getSourcePages.mockResolvedValue({ pages: [], unlisted: [] });
    await reader.fetchReaderData();
    expect(reader.sections.value).toEqual([]);
    expect(reader.progress.value).toMatchObject({ char_offset: 0, percent: 0 });
  });
});

describe('useReader reading position', () => {
  const paragraph = 'x'.repeat(400);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format: 'txt', current_source: '' });
    mocks.getBookContent.mockResolvedValue({ content: Array(6).fill(paragraph).join('\n\n') });
    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, percent: 0 });
    mocks.addReadHistory.mockResolvedValue(undefined);
    mocks.saveReadProgress.mockResolvedValue(undefined);
  });

  function blockWindow(heights: { current: number[] }): HTMLDivElement {
    const el = document.createElement('div');
    let scrollTop = 0;
    Object.defineProperty(el, 'scrollTop', { get: () => scrollTop, set: (value: number) => { scrollTop = value; } });
    Object.defineProperty(el, 'clientHeight', { get: () => 800 });
    Object.defineProperty(el, 'scrollHeight', { get: () => heights.current.reduce((sum, h) => sum + h, 0) });
    el.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    for (let i = 0; i < 6; i += 1) {
      const item = document.createElement('div');
      item.dataset.windowIndex = String(i);
      item.dataset.windowWeight = String(paragraph.length);
      item.getBoundingClientRect = () => {
        const top = heights.current.slice(0, i).reduce((sum, h) => sum + h, 0) - scrollTop;
        return { top, bottom: top + heights.current[i] } as DOMRect;
      };
      el.append(item);
    }
    return el;
  }

  function blockAt(heights: number[], y: number): number {
    let top = 0;
    return heights.findIndex((h) => (top += h) > y);
  }

  it('reopens on the saved block after estimated heights replace measured ones', async () => {
    const measured = [400, 400, 2000, 400, 400, 400];
    const estimated = [400, 400, 320, 400, 400, 400];
    const heights = { current: measured };
    const el = blockWindow(heights);
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    reader.readerRef.value = el;

    el.scrollTop = 400;
    reader.onScroll();
    heights.current = estimated;
    el.scrollTop = 0;
    await reader.syncCurrentScroll();

    expect(blockAt(estimated, el.scrollTop), `restored scrollTop ${el.scrollTop}`).toBe(1);
  });

  it('settles until blocks near the target stop changing height', async () => {
    const heights = { current: Array(6).fill(400) };
    const el = blockWindow(heights);
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    reader.readerRef.value = el;
    el.scrollTop = 1600;
    reader.onScroll();

    let frames = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames += 1;
      if (frames % 2 === 0 && frames <= 8) {
        const shrunk = frames / 2 - 1;
        heights.current = heights.current.map((height, index) => (index === shrunk ? 250 : height));
      }
      return setTimeout(() => callback(0));
    });
    try {
      el.scrollTop = 0;
      await reader.syncCurrentScroll();
    } finally {
      vi.unstubAllGlobals();
    }

    expect(el.scrollTop).toBe(1000);
  });

  it.each([
    ['holds the block when heights change after it settled', false, 3],
    ['leaves a scrolled reader alone when heights change', true, 1]
  ])('%s', async (_, scrolled, expectedBlock) => {
    let resized = () => {};
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    });
    const heights = { current: Array(6).fill(400) };
    const el = blockWindow(heights);
    const scope = effectScope();
    try {
      const reader = scope.run(() => useReader(() => 'book-1'))!;
      await reader.fetchReaderData();
      reader.readerRef.value = el;
      await nextTick();
      await reader.jumpToOffset(3 * (paragraph.length + 2) + 10);
      expect(blockAt(heights.current, el.scrollTop)).toBe(3);

      if (scrolled) {
        el.scrollTop = 500;
        reader.onScroll();
      }
      heights.current = [450, 250, 250, 400, 400, 400];
      resized();
      await settle();
      await settle();
    } finally {
      scope.stop();
      vi.unstubAllGlobals();
    }

    expect(blockAt(heights.current, el.scrollTop)).toBe(expectedBlock);
  });

  it('returns to the block on screen when heights shifted under a still reader', async () => {
    const heights = { current: Array(6).fill(400) };
    const el = blockWindow(heights);
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    reader.readerRef.value = el;
    el.scrollTop = 800;
    reader.onScroll();
    heights.current = [200, 200, 200, 800, 400, 400];
    const onScreen = blockAt(heights.current, el.scrollTop);

    await reader.jumpToOffset(0);
    expect(blockAt(heights.current, el.scrollTop)).toBe(0);
    await reader.jumpBack();

    expect(onScreen).toBe(3);
    expect(blockAt(heights.current, el.scrollTop)).toBe(onScreen);
  });

  it('puts a search hit where its own line is, not where its block is estimated to be', async () => {
    const el = blockWindow({ current: [400, 400, 400, 400, 400, 400] });
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    reader.readerRef.value = el;
    let passes = 0;

    await reader.jumpToSearchHit({ sectionIndex: 0, offset: 100 }, () => (passes++ === 0 ? null : 730));

    expect(el.scrollTop).toBe(730);
  });

  it('keeps a scroll made while it settles', async () => {
    const el = blockWindow({ current: [400, 400, 400, 400, 400, 400] });
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    reader.readerRef.value = el;

    const syncing = reader.syncCurrentScroll();
    await nextTick();
    await nextTick();
    el.scrollTop = 1200;
    await syncing;

    const recorded = reader.progress.value?.char_offset;
    reader.onScroll();
    expect(el.scrollTop).toBe(1200);
    expect(recorded).toBeGreaterThan(0);
    expect(reader.progress.value?.char_offset).toBe(recorded);
  });

  it('keeps a scroll made during its last settle pass', async () => {
    const heights = { current: [400, 400, 400, 400, 400, 400] };
    const el = blockWindow(heights);
    const reader = useReader(() => 'book-1');
    await reader.fetchReaderData();
    reader.readerRef.value = el;
    el.scrollTop = 1200;
    reader.onScroll();
    const saved = reader.progress.value?.char_offset ?? -1;

    let frames = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames += 1;
      heights.current = [heights.current[0] + 50, ...heights.current.slice(1)];
      if (frames === 16) el.scrollTop = 400;
      return setTimeout(() => callback(0));
    });
    try {
      el.scrollTop = 0;
      await reader.syncCurrentScroll();
    } finally {
      vi.unstubAllGlobals();
    }

    expect(frames, 'settle passes run').toBe(16);
    expect(el.scrollTop).toBe(400);
    expect(reader.progress.value?.char_offset, `progress after scrolling away from ${saved}`).toBeLessThan(saved);
  });

  describe('with an illustration', () => {
    const before = 'a'.repeat(1000);
    const after = 'b'.repeat(1000);
    const content = `${before}\n\n![fig](assets/fig.png)\n\n${after}`;
    const afterStart = content.indexOf(after);

    function illustratedWindow(image = { loaded: true }): HTMLDivElement {
      const el = document.createElement('div');
      let scrollTop = 0;
      const figureHeight = () => (image.loaded ? 700 : 0);
      const height = () => 800 + figureHeight();
      Object.defineProperty(el, 'scrollTop', {
        get: () => scrollTop,
        set: (value: number) => { scrollTop = Math.max(0, Math.min(height() - 100, value)); }
      });
      Object.defineProperty(el, 'clientHeight', { get: () => 100 });
      Object.defineProperty(el, 'scrollHeight', { get: height });
      el.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
      const item = document.createElement('div');
      item.dataset.windowIndex = '0';
      item.dataset.windowWeight = String(content.length);
      item.getBoundingClientRect = () => ({ top: -scrollTop, bottom: height() - scrollTop }) as DOMRect;
      const slot = document.createElement('span');
      slot.dataset.readingStart = String(before.length + 2);
      slot.dataset.readingEnd = String(afterStart);
      const figure = document.createElement('figure');
      figure.getBoundingClientRect = () => ({ top: 400 - scrollTop, bottom: 400 + figureHeight() - scrollTop }) as DOMRect;
      figure.append(document.createElement('img'));
      slot.append(figure);
      item.append(slot);
      el.append(item);
      return el;
    }

    beforeEach(() => {
      mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format: 'md', current_source: '' });
      mocks.getBookContent.mockResolvedValue({ content });
    });

    it('saves the start of the paragraph after it', async () => {
      const el = illustratedWindow();
      const reader = useReader(() => 'book-1');
      await reader.fetchReaderData();
      reader.readerRef.value = el;

      el.scrollTop = 1100;
      reader.onScroll();

      expect(reader.progress.value?.char_offset).toBe(afterStart);
    });

    it('reopens inside the paragraph after it', async () => {
      const el = illustratedWindow();
      const reader = useReader(() => 'book-1');
      await reader.fetchReaderData();
      reader.readerRef.value = el;

      el.scrollTop = 1300;
      reader.onScroll();
      const saved = reader.progress.value?.char_offset ?? -1;
      el.scrollTop = 0;
      await reader.syncCurrentScroll();

      expect(saved).toBeGreaterThan(afterStart);
      expect(el.scrollTop).toBe(1300);
    });

    it('reopens inside the paragraph after it once it loads late', async () => {
      const image = { loaded: true };
      const el = illustratedWindow(image);
      const reader = useReader(() => 'book-1');
      await reader.fetchReaderData();
      reader.readerRef.value = el;
      el.scrollTop = 1300;
      reader.onScroll();

      image.loaded = false;
      el.scrollTop = 0;
      await reader.syncCurrentScroll();
      image.loaded = true;
      el.querySelector('img')?.dispatchEvent(new Event('load'));
      await settle();

      expect(el.scrollTop).toBe(1300);
    });

    it('leaves a scrolled reader in place when it loads', async () => {
      const el = illustratedWindow();
      const reader = useReader(() => 'book-1');
      await reader.fetchReaderData();
      reader.readerRef.value = el;
      await reader.syncCurrentScroll();

      el.scrollTop = 450;
      reader.onScroll();
      el.querySelector('img')?.dispatchEvent(new Event('load'));
      await settle();

      expect(el.scrollTop).toBe(450);
    });
  });
});

describe('useReader pdf', () => {
  const destroy = vi.fn();
  const pdf = (numPages: number, outline: () => Promise<unknown> = async () => null) => ({
    numPages,
    loadingTask: { destroy },
    getOutline: outline,
    getDestination: async (name: string) => (name === 'intro' ? [{ num: 7, gen: 0 }] : null),
    getPageIndex: async ({ num }: { num: number }) => {
      if (num !== 7) throw new Error('no such page');
      return 2;
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.getBook.mockResolvedValue({ id: 'paper', title: 'Paper', format: 'pdf', current_source: 'original' });
    mocks.getSource.mockResolvedValue({ id: 'original', format: 'pdf', page_direction: 'rtl' });
    mocks.getSourceContent.mockResolvedValue('field-notes.pdf\n');
    mocks.getSourceAsset.mockResolvedValue(new Blob(['%PDF-1.7']));
    mocks.openPdfDocument.mockResolvedValue(pdf(4));
    mocks.getReadProgress.mockResolvedValue({ char_offset: 1 });
    mocks.addReadHistory.mockResolvedValue(undefined);
    mocks.saveReadProgress.mockResolvedValue(undefined);
  });

  it('opens the file source.txt names and pages through it', async () => {
    const reader = useReader(() => 'paper');
    await reader.fetchReaderData();

    expect(mocks.getSourceAsset).toHaveBeenCalledWith('paper', 'original', 'field-notes.pdf');
    expect(mocks.getSourcePages).not.toHaveBeenCalled();
    expect(reader.error.value).toBe('');
    expect(reader.pdfDocument.value?.numPages).toBe(4);
    expect(reader.pageDirection.value).toBe('rtl');
    expect(reader.pages.value).toHaveLength(4);
    expect(reader.sections.value.map((section) => section.title)).toEqual(['Page 1', 'Page 2', 'Page 3', 'Page 4']);
    expect(rememberedPdfPageCount('paper', 'original')).toBe(4);
  });

  it('restores and saves zero-based page indices, reaching 100% on the last page', async () => {
    const reader = useReader(() => 'paper');
    await reader.fetchReaderData();
    expect(reader.currentSectionIndex.value).toBe(1);
    expect(reader.progress.value).toEqual({ char_offset: 1, percent: 50 });

    reader.onScroll();
    expect(reader.progress.value?.char_offset).toBe(1);

    await reader.goToSection(3);
    await reader.flushReadingProgress();
    expect(reader.progress.value).toMatchObject({ char_offset: 3, percent: 100 });
    expect(mocks.saveReadProgress).toHaveBeenLastCalledWith('paper', expect.objectContaining({ char_offset: 3 }));
  });

  it('lists nested bookmarks in order and keeps those without a page in the book', async () => {
    mocks.openPdfDocument.mockResolvedValue(pdf(4, async () => [
      { title: ' Intro ', dest: 'intro', items: [
        { title: 'By index', dest: [3, { name: 'Fit' }], items: [] },
        { title: 'Bad page', dest: [{ num: 99, gen: 0 }], items: [] }
      ] },
      { title: 'Unknown name', dest: 'gone', items: [] },
      { title: 'Past the end', dest: [4], items: [] },
      { title: 'Website', dest: null, url: 'https://example.com', items: [] }
    ]));
    const reader = useReader(() => 'paper');
    await reader.fetchReaderData();
    await vi.waitFor(() => expect(reader.pdfOutline.value).toEqual([
      { title: 'Intro', depth: 0, page: 2 },
      { title: 'By index', depth: 1, page: 3 },
      { title: 'Bad page', depth: 1, page: null },
      { title: 'Unknown name', depth: 0, page: null },
      { title: 'Past the end', depth: 0, page: null },
      { title: 'Website', depth: 0, page: null }
    ]));
  });

  it('stays readable when the bookmarks cannot be read, and returns from page jumps', async () => {
    mocks.openPdfDocument.mockResolvedValue(pdf(4, async () => { throw new Error('broken outline'); }));
    const reader = useReader(() => 'paper');
    await reader.fetchReaderData();
    await vi.waitFor(() => expect(reader.pdfOutline.value).toBe('unreadable'));
    expect(reader.error.value).toBe('');

    await reader.goNextSection();
    expect(reader.canJumpBack.value).toBe(false);
    await reader.jumpToSection(0);
    await reader.jumpBack();
    expect(reader.currentSectionIndex.value).toBe(2);
    expect(reader.progress.value).toEqual({ char_offset: 2, percent: 75 });
    await reader.jumpForward();
    expect(reader.currentSectionIndex.value).toBe(0);
  });

  it('records the first page of a pdf that has no record yet', async () => {
    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, unread: true });
    const reader = useReader(() => 'paper');
    await reader.fetchReaderData();
    await reader.flushReadingProgress();
    expect(mocks.saveReadProgress).toHaveBeenCalledExactlyOnceWith('paper', expect.objectContaining({ char_offset: 0 }));
  });

  it('clamps a saved page past the end to the last page', async () => {
    mocks.getReadProgress.mockResolvedValue({ char_offset: 40 });
    const reader = useReader(() => 'paper');
    await reader.fetchReaderData();
    expect(reader.currentSectionIndex.value).toBe(3);
  });

  it('reports an unopenable file without touching the saved page', async () => {
    mocks.openPdfDocument.mockRejectedValue(new Error('This PDF could not be opened. The file may be damaged.'));
    const reader = useReader(() => 'paper');
    await reader.fetchReaderData();
    await reader.flushReadingProgress();

    expect(reader.error.value).toBe('This PDF could not be opened. The file may be damaged.');
    expect(reader.loading.value).toBe(false);
    expect(reader.pages.value).toEqual([]);
    expect(reader.title.value).toBe('Paper');
    expect(mocks.saveReadProgress).not.toHaveBeenCalled();
  });

  it('releases a document that finishes opening after the reader is gone', async () => {
    const opening = deferred<ReturnType<typeof pdf>>();
    mocks.openPdfDocument.mockReturnValue(opening.promise);
    const scope = effectScope();
    const reader = scope.run(() => useReader(() => 'paper'))!;
    const fetching = reader.fetchReaderData();
    await settle();
    scope.stop();
    opening.resolve(pdf(4));
    await fetching;

    expect(destroy).toHaveBeenCalledOnce();
    expect(reader.pdfDocument.value).toBeNull();
  });

  it('releases the previous document when the book is reloaded', async () => {
    const reader = useReader(() => 'paper');
    await reader.fetchReaderData();
    await reader.fetchReaderData();
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
