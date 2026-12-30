import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  importBook: vi.fn(),
  importBookFromLocalPath: vi.fn(),
  notifyImportFinished: vi.fn(async () => undefined),
  createSource: vi.fn(),
  getBookContent: vi.fn()
}));

vi.mock('@/providers', () => ({
  bookshelfWriter: () => mocks,
  getBookshelfProvider: () => mocks
}));

vi.mock('@/i18n', () => ({
  t: (key: string, params?: { files?: string }) => (params?.files ? `${key} ${params.files}` : key)
}));

import { useImportBook, type ImportUnit } from './useImportBook';

function bookFile(name: string): File {
  return new File(['content'], name, { type: 'text/plain' });
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('useImportBook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('accepts CBZ files from selection and drop without EPUB options', async () => {
    mocks.importBook.mockResolvedValue({ id: 'comic' });
    const book = useImportBook();
    book.setBookFiles([new File(['zip'], 'Comic.CBZ', { type: 'application/zip' })]);
    expect(book.error.value).toBe('');
    expect(book.files.value[0].title).toBe('Comic');
    const result = await book.submitFiles('/');
    expect(result?.successCount).toBe(1);
    expect(mocks.importBook).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Novel.fb2.zip', 'Novel'],
    ['Vol.1.AZW3', 'Vol.1'],
    ['Comic.cbr', 'Comic']
  ])('uploads %s titled %s', async (name, title) => {
    mocks.importBook.mockResolvedValue({ id: 'kept' });
    const book = useImportBook();
    book.setBookFiles([bookFile(name)]);
    await book.submitFiles('/');
    expect(mocks.importBook).toHaveBeenCalledWith(expect.objectContaining({ title, strategy: undefined }));
  });

  it('names the FB2 files that were only kept', async () => {
    mocks.importBook.mockResolvedValueOnce({ id: 'a', format: 'file' }).mockResolvedValueOnce({ id: 'b', format: 'md' });
    mocks.importBook.mockResolvedValueOnce({ id: 'c', format: 'file' });
    const book = useImportBook();
    book.setBookFiles([bookFile('a.fb2'), bookFile('b.fbz'), bookFile('c.mobi')]);
    const result = await book.submitFiles('/');
    expect(result?.failedCount).toBe(0);
    expect(book.notice.value).toBe('libraryForms.importBook.results.notConverted a.fb2');
    book.setBookFiles([]);
    expect(book.notice.value).toBe('');
  });

  it('names a desktop FB2 file that was only kept', async () => {
    mocks.importBookFromLocalPath.mockResolvedValueOnce({ id: 'a', format: 'file' });
    const book = useImportBook();
    await book.submitLocalPaths(['/books/a.fb2.zip'], '/');
    expect(book.notice.value).toBe('libraryForms.importBook.results.notConverted a.fb2.zip');
  });

  it.each([['plain', 'plain'], ['images', 'markdown']] as const)('sends a chosen %s layout for FB2 as %s', async (chosen, sent) => {
    mocks.importBook.mockResolvedValue({ id: 'a' });
    const book = useImportBook();
    book.setEpubStrategy({ preset: chosen, include_description: false });
    book.setBookFiles([bookFile('a.fb2')]);
    await book.submitFiles('/');
    expect(mocks.importBook).toHaveBeenCalledWith(
      expect.objectContaining({ strategy: { preset: sent, include_description: false } })
    );
  });

  it.each(['a.zip', 'a.doc', 'a.docm', 'a.html'])('never sends %s', async (name) => {
    const book = useImportBook();
    book.setBookFiles([bookFile(name)]);
    expect(book.files.value).toEqual([]);
    expect(book.skippedFiles.value).toEqual([name]);
    await expect(book.submitFiles('/')).resolves.toBeNull();
    expect(mocks.importBook).not.toHaveBeenCalled();
  });

  it('never sends an unsupported desktop path', async () => {
    mocks.importBookFromLocalPath.mockResolvedValue({ id: 'a' });
    const book = useImportBook();
    const result = await book.submitLocalPaths(['/books/a.zip', '/books/b.txt'], '/');
    expect(mocks.importBookFromLocalPath.mock.calls.map(([path]) => path)).toEqual(['/books/b.txt']);
    expect(result).toMatchObject({ total: 1, successCount: 1, failedCount: 0 });
    expect(book.notice.value).toBe('libraryForms.importBook.results.skipped a.zip');
  });

  it('keeps the running batch when submitted again', async () => {
    let finish!: (value: { id: string }) => void;
    mocks.importBook.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const book = useImportBook();
    book.setBookFiles([bookFile('a.txt')]);
    const done = book.submitFiles('/');
    await expect(book.submitFiles('/')).resolves.toBeNull();
    expect(book.files.value[0].status).toBe('importing');
    finish({ id: 'a' });
    expect((await done)?.successCount).toBe(1);
  });

  it('advances the N / M progress as each file finishes', async () => {
    const resolvers: Array<(value: { id: string }) => void> = [];
    mocks.importBook.mockImplementation(
      () => new Promise((resolve) => { resolvers.push(resolve); })
    );

    const book = useImportBook();
    book.setBookFiles([bookFile('a.txt'), bookFile('b.txt'), bookFile('c.txt')]);
    const done = book.submitFiles('/');

    expect(book.progress.value.total).toBe(3);
    expect(book.progress.value.current).toBe(1);
    expect(book.progress.value.filename).toBe('a.txt');
    expect(book.progress.value.percentage).toBe(0);
    expect(mocks.importBook).toHaveBeenCalledTimes(1);

    resolvers[0]({ id: 'id-a' });
    await flush();
    expect(book.progress.value.completed).toBe(1);
    expect(book.progress.value.current).toBe(2);
    expect(mocks.importBook).toHaveBeenCalledTimes(2);

    resolvers[1]({ id: 'id-b' });
    await flush();
    expect(book.progress.value.current).toBe(3);

    resolvers[2]({ id: 'id-c' });
    const result = await done;

    expect(result?.successCount).toBe(3);
    expect(book.progress.value.completed).toBe(3);
    expect(book.progress.value.percentage).toBe(100);
    expect(book.success.value).toBe('libraryForms.importBook.results.many');
  });

  it('stops sending after abort and marks the remainder cancelled', async () => {
    const resolvers: Array<(value: { id: string }) => void> = [];
    mocks.importBook.mockImplementation(
      () => new Promise((resolve) => { resolvers.push(resolve); })
    );

    const book = useImportBook();
    book.setBookFiles([bookFile('a.txt'), bookFile('b.txt'), bookFile('c.txt')]);
    const done = book.submitFiles('/');

    resolvers[0]({ id: 'id-a' });
    await flush();
    expect(mocks.importBook).toHaveBeenCalledTimes(2);

    book.abort();
    expect(book.cancelRequested.value).toBe(true);

    resolvers[1]({ id: 'id-b' });
    const result = await done;

    expect(mocks.importBook).toHaveBeenCalledTimes(2);
    expect(book.files.value[2].status).toBe('cancelled');
    expect(book.files.value.some((item) => item.status === 'failed')).toBe(false);
    expect(result?.successCount).toBe(2);
    expect(result?.cancelledCount).toBe(1);
    expect(result?.failedCount).toBe(0);
    expect(result?.cancelled).toBe(true);
    expect(book.success.value).toBe('libraryForms.importBook.results.partial');
    expect(book.error.value).toBe('');
  });

  it('aggregates a partial-success result when one file fails', async () => {
    mocks.importBook
      .mockResolvedValueOnce({ id: 'id-a' })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ id: 'id-c' });

    const book = useImportBook();
    book.setBookFiles([bookFile('a.txt'), bookFile('b.txt'), bookFile('c.txt')]);
    const result = await book.submitFiles('/');

    expect(result?.successCount).toBe(2);
    expect(result?.failedCount).toBe(1);
    expect(result?.cancelled).toBe(false);
    expect(result?.firstImportedId).toBe('id-a');
    expect(book.files.value[1].status).toBe('failed');
    expect(book.files.value[1].error).toBe('libraryForms.importBook.errors.unknown');
    expect(book.success.value).toBe('libraryForms.importBook.results.partial');
    expect(book.error.value).toBe('libraryForms.importBook.errors.someFailed');
  });

  it('retries only the files that did not import', async () => {
    mocks.importBook
      .mockResolvedValueOnce({ id: 'id-a' })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ id: 'id-b' });

    const book = useImportBook();
    book.setBookFiles([bookFile('a.txt'), bookFile('b.txt')]);
    expect(book.canRetry.value).toBe(false);
    await book.submitFiles('/');
    expect(book.canRetry.value).toBe(true);

    const result = await book.retry();

    expect(mocks.importBook.mock.calls.map(([payload]) => payload.file.name)).toEqual(['a.txt', 'b.txt', 'b.txt']);
    expect(result).toMatchObject({ total: 2, successCount: 2, failedCount: 0, firstImportedId: 'id-a' });
    expect(book.error.value).toBe('');
    expect(book.canRetry.value).toBe(false);
  });

  it('retries failed desktop paths in the same folder', async () => {
    mocks.importBookFromLocalPath
      .mockResolvedValueOnce({ id: 'id-a' })
      .mockResolvedValueOnce({ error: 'boom' })
      .mockResolvedValueOnce({ id: 'id-b' });

    const book = useImportBook();
    await book.submitLocalPaths(['/tmp/a.txt', '/tmp/b.txt'], '/novels');
    const result = await book.retry();

    expect(mocks.importBookFromLocalPath.mock.calls.map(([path]) => path)).toEqual([
      '/tmp/a.txt',
      '/tmp/b.txt',
      '/tmp/b.txt'
    ]);
    expect(mocks.importBookFromLocalPath.mock.lastCall?.[1]).toBe(mocks.importBookFromLocalPath.mock.calls[0][1]);
    expect(result?.successCount).toBe(2);
  });

  it('forgets the failed batch once other files are chosen', async () => {
    mocks.importBook.mockRejectedValueOnce(new Error('boom'));
    const book = useImportBook();
    book.setBookFiles([bookFile('a.txt')]);
    await book.submitFiles('/');

    book.setBookFiles([bookFile('b.txt')]);

    expect(book.canRetry.value).toBe(false);
    await expect(book.retry()).resolves.toBeNull();
  });

  it('leaves single-file import wording unchanged', async () => {
    mocks.importBook.mockResolvedValue({ id: 'id-a' });

    const book = useImportBook();
    book.setBookFiles([bookFile('solo.txt')]);
    const result = await book.submitFiles('/');

    expect(result?.total).toBe(1);
    expect(result?.successCount).toBe(1);
    expect(result?.cancelled).toBe(false);
    expect(book.success.value).toBe('libraryForms.importBook.results.one');
    expect(book.progress.value.total).toBe(1);
  });

  it('classifies an abort-driven executor rejection as cancelled', async () => {
    const executor = vi.fn((unit: ImportUnit, signal: AbortSignal) =>
      unit.filename === 'a'
        ? Promise.resolve({ id: 'id-a' })
        : new Promise<never>((_, reject) => {
            signal.addEventListener('abort', () => reject(new Error('aborted')));
          })
    );

    const book = useImportBook();
    const done = book.submit(
      [{ filename: 'a', title: 'A' }, { filename: 'b', title: 'B' }],
      executor
    );

    await flush();
    book.abort();
    const result = await done;

    expect(result?.successCount).toBe(1);
    expect(result?.failedCount).toBe(0);
    expect(result?.cancelledCount).toBe(1);
    expect(result?.cancelled).toBe(true);
    expect(book.files.value[1].status).toBe('cancelled');
    expect(book.success.value).toBe('libraryForms.importBook.results.partial');
    expect(book.error.value).toBe('');
  });

  it('advances the N / M progress for desktop host paths', async () => {
    const resolvers: Array<(value: { id: string; path: string }) => void> = [];
    mocks.importBookFromLocalPath.mockImplementation(
      () => new Promise((resolve) => { resolvers.push(resolve); })
    );

    const book = useImportBook();
    const done = book.submitLocalPaths(
      ['/books/a.txt', '/books/b.txt', '/books/c.txt'],
      '/'
    );

    expect(book.progress.value.total).toBe(3);
    expect(book.progress.value.current).toBe(1);
    expect(book.progress.value.filename).toBe('a.txt');
    expect(mocks.importBookFromLocalPath).toHaveBeenCalledTimes(1);
    expect(mocks.importBookFromLocalPath).toHaveBeenLastCalledWith('/books/a.txt', '/');
    expect(mocks.importBook).not.toHaveBeenCalled();

    resolvers[0]({ id: 'id-a', path: '/books/a.txt' });
    await flush();
    expect(book.progress.value.completed).toBe(1);
    expect(book.progress.value.current).toBe(2);
    expect(book.progress.value.filename).toBe('b.txt');

    resolvers[1]({ id: 'id-b', path: '/books/b.txt' });
    await flush();
    expect(book.progress.value.current).toBe(3);

    resolvers[2]({ id: 'id-c', path: '/books/c.txt' });
    const result = await done;

    expect(result?.successCount).toBe(3);
    expect(result?.firstImportedId).toBe('id-a');
    expect(book.files.value.map((item) => item.status)).toEqual(['success', 'success', 'success']);
    expect(book.progress.value.percentage).toBe(100);
  });

  it('imports desktop EPUB paths at once and leaves the strategy to the server default', async () => {
    mocks.importBookFromLocalPath
      .mockResolvedValueOnce({ id: 'id-novel', path: '/books/novel.epub' })
      .mockResolvedValueOnce({ id: 'id-a', path: '/books/a.txt' });

    const book = useImportBook();
    book.showDefaultEpubStrategy({ preset: 'images', include_description: true });
    const result = await book.submitLocalPaths(['/books/novel.epub', '/books/a.txt'], '/novels');

    expect(result?.successCount).toBe(2);
    expect(mocks.importBookFromLocalPath).toHaveBeenNthCalledWith(1, '/books/novel.epub', 'novels');
    expect(mocks.importBookFromLocalPath).toHaveBeenNthCalledWith(2, '/books/a.txt', 'novels');
  });

  it('forgets the last batch EPUB choice once the dialog resets', async () => {
    mocks.importBookFromLocalPath.mockResolvedValue({ id: 'id-novel', path: '/books/novel.epub' });

    const book = useImportBook();
    book.showDefaultEpubStrategy({ preset: 'plain', include_description: false });
    book.setEpubStrategy({ preset: 'images', include_description: true });
    book.reset();
    expect(book.epubStrategy.value).toEqual({ preset: 'plain', include_description: false });
    await book.submitLocalPaths(['/books/novel.epub'], '/novels');

    expect(mocks.importBookFromLocalPath).toHaveBeenCalledWith('/books/novel.epub', 'novels');
  });

  it('sends a desktop EPUB the strategy chosen for this import', async () => {
    mocks.importBookFromLocalPath.mockResolvedValue({ id: 'id-comic', path: '/books/comic.epub' });

    const book = useImportBook();
    book.setEpubStrategy({ preset: 'images', include_description: true });
    await book.submitLocalPaths(['/books/comic.epub'], '/comics');

    expect(mocks.importBookFromLocalPath).toHaveBeenCalledWith(
      '/books/comic.epub',
      'comics',
      JSON.stringify({ preset: 'images', include_description: true })
    );
  });

  it('leaves an uploaded EPUB to the server default until a strategy is chosen', async () => {
    mocks.importBook.mockResolvedValue({ id: 'novel' });
    const book = useImportBook();
    book.showDefaultEpubStrategy({ preset: 'plain', include_description: false });
    book.setBookFiles([new File(['zip'], 'novel.epub', { type: 'application/epub+zip' })]);

    await book.submitFiles('/');

    expect(mocks.importBook).toHaveBeenCalledWith(expect.objectContaining({ strategy: undefined }));
  });

  it('sends the images preset with an uploaded EPUB', async () => {
    mocks.importBook.mockResolvedValue({ id: 'comic' });
    const book = useImportBook();
    book.setBookFiles([new File(['zip'], 'comic.epub', { type: 'application/epub+zip' })]);
    book.setEpubStrategy({ preset: 'images', include_description: true });

    await book.submitFiles('/');

    expect(mocks.importBook).toHaveBeenCalledWith(expect.objectContaining({
      title: '',
      strategy: { preset: 'images', include_description: true }
    }));
  });

  it('reports a per-file desktop import error as a failed unit', async () => {
    mocks.importBookFromLocalPath
      .mockResolvedValueOnce({ id: 'id-a', path: '/books/a.txt' })
      .mockResolvedValueOnce({ path: '/books/b.txt', error: 'unsupported file' });

    const book = useImportBook();
    const result = await book.submitLocalPaths(['/books/a.txt', '  ', '/books/b.txt'], '/sci-fi');

    expect(mocks.importBookFromLocalPath).toHaveBeenCalledTimes(2);
    expect(result?.total).toBe(2);
    expect(result?.successCount).toBe(1);
    expect(result?.failedCount).toBe(1);
    expect(book.files.value[1].status).toBe('failed');
    expect(book.files.value[1].error).toBe('libraryForms.importBook.errors.unknown');
    expect(book.success.value).toBe('libraryForms.importBook.results.partial');
    expect(book.error.value).toBe('libraryForms.importBook.errors.someFailed');
  });

  it('notifies the counts once a multi-book import finishes', async () => {
    mocks.importBookFromLocalPath
      .mockResolvedValueOnce({ id: 'id-a', path: '/books/a.txt' })
      .mockResolvedValueOnce({ path: '/books/b.txt', error: 'unsupported file' });

    await useImportBook().submitLocalPaths(['/books/a.txt', '/books/b.txt'], '/');

    expect(mocks.notifyImportFinished).toHaveBeenCalledTimes(1);
    expect(mocks.notifyImportFinished).toHaveBeenCalledWith(
      'importNotification.title',
      'importNotification.booksWithFailures'
    );
  });

  it('does not notify for a single-book import', async () => {
    mocks.importBookFromLocalPath.mockResolvedValueOnce({ id: 'id-a', path: '/books/a.txt' });

    await useImportBook().submitLocalPaths(['/books/a.txt'], '/');

    expect(mocks.notifyImportFinished).not.toHaveBeenCalled();
  });

  it('does not notify for a cancelled import', async () => {
    const book = useImportBook();
    const done = book.submit(
      [{ filename: 'x', title: 'X' }, { filename: 'y', title: 'Y' }],
      async () => {
        book.abort();
        return { id: 'id-x' };
      }
    );

    expect((await done)?.cancelled).toBe(true);
    expect(mocks.notifyImportFinished).not.toHaveBeenCalled();
  });

  it('drives an arbitrary executor without touching File uploads', async () => {
    const executor = vi.fn(async (unit: ImportUnit) => ({ id: `id-${unit.filename}` }));
    const units: ImportUnit[] = [
      { filename: 'x', title: 'X' },
      { filename: 'y', title: 'Y' }
    ];

    const book = useImportBook();
    const result = await book.submit(units, executor);

    expect(mocks.importBook).not.toHaveBeenCalled();
    expect(executor).toHaveBeenCalledTimes(2);
    expect(result?.successCount).toBe(2);
    expect(result?.firstImportedId).toBe('id-x');
    expect(book.files.value.map((item) => item.status)).toEqual(['success', 'success']);
  });

  it('leaves a chaptered TXT import as plain text for the sources page to convert', async () => {
    mocks.importBook.mockResolvedValue({ id: 'id-a' });
    mocks.getBookContent.mockResolvedValue({ content: '第一章 開始\n內容\n第二章 結束\n' });

    const book = useImportBook();
    book.setBookFiles([bookFile('novel.txt')]);
    const result = await book.submitFiles('/');
    await flush();

    expect(result?.successCount).toBe(1);
    expect(mocks.getBookContent).not.toHaveBeenCalled();
    expect(mocks.createSource).not.toHaveBeenCalled();
    expect('chapterSuggestion' in book).toBe(false);
  });

  it('clears the retained selection without wiping the result message', async () => {
    mocks.importBook.mockResolvedValue({ id: 'id-a' });

    const book = useImportBook();
    book.setBookFiles([bookFile('a.txt')]);
    await book.submitFiles('/');
    expect(book.files.value.length).toBe(1);
    expect(book.success.value).toBe('libraryForms.importBook.results.one');

    book.clearImportSelection();
    expect(book.files.value.length).toBe(0);
    expect(book.success.value).toBe('libraryForms.importBook.results.one');
  });
});

vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => mocks }));
