// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getBook: vi.fn(),
  getReadProgress: vi.fn(),
  getSource: vi.fn(),
  getBookContent: vi.fn(),
  getSourceContent: vi.fn(),
  getSourcePages: vi.fn(),
  deleteBook: vi.fn()
}));

vi.mock('@/providers', () => ({
  getBookshelfProvider: () => mocks,
  bookshelfWriter: () => mocks
}));

import { getReadingAction, resolveReadingPercent } from '@/features/library/utils/bookDetail';
import { useBookDetail } from './useBookDetail';
import { mount } from '../../../../testing/mount';
import { BookNotDownloadedError } from '@/providers/serverUnreachableError';
import { t } from '@/i18n';
import { rememberPdfPageCount } from '@/utils/pdfPageCounts';

describe('useBookDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBook.mockResolvedValue({
      id: 'book-1',
      title: 'Book',
      format: 'txt',
      current_source: 'source-1'
    });
    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, percent: 0 });
    mocks.getSource.mockResolvedValue({ id: 'source-1', format: 'txt' });
    mocks.getBookContent.mockResolvedValue({ content: 'body' });
    mocks.getSourceContent.mockResolvedValue('body');
  });

  it('loads the book together with its current source', async () => {
    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(detail.book.value?.id).toBe('book-1');
    expect(detail.currentSource.value?.id).toBe('source-1');
    expect(detail.error.value).toBe('');
  });

  it.each(['resolves', 'rejects'])('ignores an earlier book whose request %s late', async (outcome) => {
    let settleFirst = (): void => {};
    mocks.getBook.mockImplementation((id: string) =>
      id === 'book-1'
        ? new Promise((resolve, reject) => {
            settleFirst = () => (outcome === 'resolves' ? resolve({ id, title: id, format: 'txt' }) : reject(new Error('late')));
          })
        : Promise.resolve({ id, title: id, format: 'txt' })
    );
    let bookID = 'book-1';
    const detail = useBookDetail(() => bookID);
    const first = detail.fetchDetail();
    bookID = 'book-2';
    await detail.fetchDetail();
    settleFirst();
    await first;

    expect(detail.book.value?.id).toBe('book-2');
    expect(detail.error.value).toBe('');
    expect(detail.loading.value).toBe(false);
  });

  it('still shows the book when the current source cannot be fetched', async () => {
    mocks.getSource.mockRejectedValue(new Error('source not found'));

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(detail.book.value?.id).toBe('book-1');
    expect(detail.currentSource.value).toBeNull();
    expect(detail.error.value).toBe('');
  });

  it('still shows the book when the content length cannot be measured', async () => {
    mocks.getReadProgress.mockResolvedValue({ char_offset: 120 });
    mocks.getSourceContent.mockRejectedValue(new Error('source not found'));
    mocks.getBookContent.mockRejectedValue(new Error('source not found'));

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(detail.book.value?.id).toBe('book-1');
    expect(detail.progressContentLength.value).toBeNull();
    expect(detail.error.value).toBe('');
  });

  it('reads the content once for both the chapter list and the percentage', async () => {
    mocks.getBook.mockResolvedValue({
      id: 'book-1',
      title: 'Book',
      format: 'md',
      current_source: 'source-1'
    });
    mocks.getSource.mockResolvedValue({ id: 'source-1', format: 'md' });
    mocks.getReadProgress.mockResolvedValue({ char_offset: 12 });
    mocks.getSourceContent.mockResolvedValue('## One\nBody\n## Two\nMore');

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(mocks.getSourceContent).toHaveBeenCalledTimes(1);
    expect(mocks.getBookContent).not.toHaveBeenCalled();
    expect(detail.chapters.value.map((chapter) => chapter.title)).toEqual(['One', 'Two']);
    expect(detail.progressContentLength.value).toBe('## One\nBody\n## Two\nMore'.length);
  });

  it('does not read the content for a txt book that already knows its percentage', async () => {
    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(mocks.getBookContent).not.toHaveBeenCalled();
    expect(detail.chapters.value).toEqual([]);
  });

  it('follows the source format over the book format', async () => {
    mocks.getSource.mockResolvedValue({ id: 'source-1', format: 'md' });
    mocks.getSourceContent.mockResolvedValue('## Only\nBody');

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(detail.chapters.value).toEqual([{ index: 0, title: 'Only' }]);
  });

  it('lists no chapters for Markdown without a single H2', async () => {
    mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format: 'md' });
    mocks.getBookContent.mockResolvedValue({ content: '# Title\nJust prose.' });

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(detail.chapters.value).toEqual([]);
    expect(detail.error.value).toBe('');
  });

  it('still shows the book when the chapter text cannot be read', async () => {
    mocks.getBook.mockResolvedValue({
      id: 'book-1',
      title: 'Book',
      format: 'md',
      current_source: 'source-1'
    });
    mocks.getSource.mockResolvedValue({ id: 'source-1', format: 'md' });
    mocks.getSourceContent.mockRejectedValue(new Error('source not found'));
    mocks.getBookContent.mockRejectedValue(new Error('source not found'));

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(detail.book.value?.id).toBe('book-1');
    expect(detail.chapters.value).toEqual([]);
    expect(detail.error.value).toBe('');
  });

  it('reads the chapters from the source the reader will open', async () => {
    mocks.getSourceContent.mockResolvedValue('## Current\nBody');
    mocks.getBookContent.mockResolvedValue({ content: '## Newest\nOther body' });
    mocks.getSource.mockResolvedValue({ id: 'source-1', format: 'md' });

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(mocks.getSourceContent).toHaveBeenCalledWith('book-1', 'source-1');
    expect(detail.chapters.value).toEqual([{ index: 0, title: 'Current' }]);
  });

  it('falls back to the book content when the current source is gone', async () => {
    mocks.getSource.mockResolvedValue({ id: 'source-1', format: 'md' });
    mocks.getSourceContent.mockRejectedValue(new Error('source not found'));
    mocks.getBookContent.mockResolvedValue({ content: '## Survivor\nBody' });

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(detail.chapters.value).toEqual([{ index: 0, title: 'Survivor' }]);
    expect(detail.error.value).toBe('');
  });

  it('uses parsed comic pages for completion and the reread action', async () => {
    mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Comic', format: 'images', current_source: 'source-1' });
    mocks.getSource.mockResolvedValue({ id: 'source-1', format: 'images' });
    mocks.getReadProgress.mockResolvedValue({ char_offset: 2 });
    mocks.getSourceContent.mockResolvedValue('a.png\nb.png\nc.png\n');
    mocks.getSourcePages.mockResolvedValue({
      pages: [
        { name: 'a.png', missing: false },
        { name: 'b.png', missing: true },
        { name: 'c.png', missing: false }
      ],
      unlisted: ['unused.png']
    });

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    const percent = resolveReadingPercent(detail.progress.value, detail.progressContentLength.value ?? undefined);
    expect(percent).toBe(100);
    expect(getReadingAction(percent)).toBe('reread');
    expect(detail.progress.value?.char_offset).toBe(2);
    expect(mocks.getSourcePages).toHaveBeenCalledWith('book-1', 'source-1');
    expect(mocks.getSourcePages).toHaveBeenCalledTimes(1);
    expect(mocks.getSource).toHaveBeenCalledTimes(1);
    expect(detail.currentSource.value?.page_list?.pages).toHaveLength(3);
    expect(mocks.getSourceContent).not.toHaveBeenCalled();
    expect(mocks.getBookContent).not.toHaveBeenCalled();

    mocks.getReadProgress.mockResolvedValue({ char_offset: 0 });
    await detail.fetchDetail();
    expect(detail.progress.value?.percent).toBe(33);
    expect(getReadingAction(detail.progress.value?.percent)).toBe('continue');

    mocks.getReadProgress.mockResolvedValue({ char_offset: 0, unread: true });
    await detail.fetchDetail();
    expect(resolveReadingPercent(detail.progress.value)).toBe(0);
    expect(getReadingAction(resolveReadingPercent(detail.progress.value))).toBe('start');
  });

  describe('a pdf book', () => {
    beforeEach(() => {
      mocks.getBook.mockResolvedValue({ id: 'paper', title: 'Paper', format: 'pdf', current_source: 'original' });
      mocks.getSource.mockResolvedValue({ id: 'original', format: 'pdf' });
      mocks.getSourceContent.mockResolvedValue('paper.pdf\n');
      mocks.getReadProgress.mockResolvedValue({ char_offset: 2 });
    });

    it('computes the percentage from the page count this device last read', async () => {
      rememberPdfPageCount('paper', 'original', 8);
      const detail = useBookDetail(() => 'paper');
      await detail.fetchDetail();

      expect(detail.progress.value?.percent).toBe(38);
      expect(resolveReadingPercent(detail.progress.value, detail.progressContentLength.value ?? undefined)).toBe(38);
      expect(mocks.getSourceContent).not.toHaveBeenCalled();
      expect(mocks.getBookContent).not.toHaveBeenCalled();
      expect(mocks.getSourcePages).not.toHaveBeenCalled();
    });

    it('starts at 0% without a record here, though another shelf remembered the page count', async () => {
      rememberPdfPageCount('paper', 'original', 6);
      mocks.getReadProgress.mockResolvedValue({ char_offset: 0, unread: true });
      const detail = useBookDetail(() => 'paper');
      await detail.fetchDetail();
      expect(resolveReadingPercent(detail.progress.value)).toBe(0);

      mocks.getReadProgress.mockResolvedValue({ char_offset: 0 });
      await detail.fetchDetail();
      expect(resolveReadingPercent(detail.progress.value)).toBe(17);
    });

    it('reaches 100% on the last page', async () => {
      rememberPdfPageCount('paper', 'original', 3);
      const detail = useBookDetail(() => 'paper');
      await detail.fetchDetail();
      expect(detail.progress.value?.percent).toBe(100);
    });

    it('does not measure the file name as text when the page count is unknown', async () => {
      const detail = useBookDetail(() => 'unknown-paper');
      mocks.getBook.mockResolvedValue({ id: 'unknown-paper', title: 'Paper', format: 'pdf', current_source: 'original' });
      await detail.fetchDetail();

      expect(detail.progress.value?.percent).toBeUndefined();
      expect(detail.progressContentLength.value).toBeNull();
      expect(mocks.getSourceContent).not.toHaveBeenCalled();
    });
  });

  it('explains a book that is neither downloaded nor reachable', async () => {
    mocks.getBook.mockRejectedValue(new BookNotDownloadedError());

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(detail.error.value).toBe(t('downloads.detail.notDownloaded'));
  });

  it('reports an error when the book itself cannot be fetched', async () => {
    mocks.getBook.mockRejectedValue(new Error('book not found'));

    const detail = useBookDetail(() => 'book-1');
    await detail.fetchDetail();

    expect(detail.book.value).toBeNull();
    expect(detail.error.value).toBe('book not found');
  });

  describe('when the window regains focus', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      mocks.getReadProgress.mockResolvedValue({ char_offset: 0, unread: true });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    async function openDetail() {
      let detail!: ReturnType<typeof useBookDetail>;
      const page = mount({
        setup() {
          detail = useBookDetail(() => 'book-1');
          return () => null;
        }
      });
      await detail.fetchDetail();
      const percent = () =>
        resolveReadingPercent(detail.progress.value, detail.progressContentLength.value ?? undefined);
      return { detail, page, percent };
    }

    async function focusWindow(): Promise<void> {
      window.dispatchEvent(new Event('focus'));
      await vi.advanceTimersByTimeAsync(0);
    }

    it.each([
      { format: 'txt', offset: 2, expected: 50 },
      { format: 'md', offset: 2, expected: 50 },
      { format: 'images', offset: 1, expected: 50 },
      { format: 'pdf', offset: 1, expected: 50 }
    ])('rereads the progress of a $format book', async ({ format, offset, expected }) => {
      mocks.getBook.mockResolvedValue({ id: 'book-1', title: 'Book', format, current_source: 'source-1' });
      mocks.getSource.mockResolvedValue({ id: 'source-1', format });
      mocks.getSourcePages.mockResolvedValue({
        pages: ['a', 'b', 'c', 'd'].map((name) => ({ name, missing: false })),
        unlisted: []
      });
      const { detail, percent } = await openDetail();
      expect(percent()).toBe(0);

      if (format === 'pdf') rememberPdfPageCount('book-1', 'source-1', 4);
      mocks.getReadProgress.mockResolvedValue({ char_offset: offset });
      const shownBook = detail.book.value;
      window.dispatchEvent(new Event('focus'));
      expect(detail.loading.value).toBe(false);
      await vi.advanceTimersByTimeAsync(0);

      expect(percent()).toBe(expected);
      expect(getReadingAction(percent())).toBe('continue');
      expect(detail.book.value).toBe(shownBook);
      expect(mocks.getBook).toHaveBeenCalledTimes(1);
      expect(mocks.getSource).toHaveBeenCalledTimes(1);
    });

    it('rereads once more for a reader still saving its position', async () => {
      const { percent } = await openDetail();
      await focusWindow();
      expect(percent()).toBe(0);

      mocks.getReadProgress.mockResolvedValue({ char_offset: 1 });
      await vi.advanceTimersByTimeAsync(1000);
      expect(percent()).toBe(25);
    });

    it.each(['progress', 'content'])('keeps what it shows when the %s cannot be read', async (failing) => {
      const { detail, percent } = await openDetail();
      mocks.getReadProgress.mockResolvedValue({ char_offset: 2 });
      if (failing === 'progress') {
        mocks.getReadProgress.mockRejectedValue(new Error('locked'));
      } else {
        mocks.getSourceContent.mockRejectedValue(new Error('offline'));
        mocks.getBookContent.mockRejectedValue(new Error('offline'));
      }
      await focusWindow();

      expect(percent()).toBe(0);
      expect(detail.progress.value).toEqual({ char_offset: 0, unread: true });
      expect(detail.error.value).toBe('');
    });

    it('drops a reread that a full reload overtakes', async () => {
      const { detail } = await openDetail();
      let finish!: (progress: { char_offset: number }) => void;
      mocks.getReadProgress.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
      window.dispatchEvent(new Event('focus'));
      mocks.getReadProgress.mockResolvedValue({ char_offset: 3 });
      await detail.fetchDetail();
      finish({ char_offset: 1 });
      await vi.advanceTimersByTimeAsync(0);

      expect(detail.progress.value?.char_offset).toBe(3);
    });

    it('stops rereading once the page is gone', async () => {
      const { page } = await openDetail();
      await focusWindow();
      page.unmount();
      mocks.getReadProgress.mockClear();
      await vi.advanceTimersByTimeAsync(1000);
      await focusWindow();

      expect(mocks.getReadProgress).not.toHaveBeenCalled();
    });
  });
});
