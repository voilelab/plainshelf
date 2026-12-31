/**
 * @vitest-environment jsdom
 */
import { ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '@/types/book';
import type { TaskChain, TaskStatus } from '@/types/task';

const mocks = vi.hoisted(() => ({
  copyBook: vi.fn(),
  transferBook: vi.fn(),
  getTaskChain: vi.fn(),
  push: vi.fn(),
  fetchBooks: vi.fn(),
  fetchFolders: vi.fn(),
  folders: ['', 'fiction', 'notes'],
  sourceDownloadLink: vi.fn(),
  bookPackageLink: vi.fn(),
  platform: { downloadsByLink: true } as Record<string, unknown>,
  provider: { listSources: vi.fn(), downloadSource: vi.fn(), downloadBookPackage: vi.fn() }
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push })
}));

vi.mock('@/composables/useReaderLaunch', () => ({
  useReaderLaunch: () => ({ launchReader: vi.fn(), onReaderLinkClick: vi.fn() })
}));

vi.mock('@/providers', () => ({
  bookshelfWriter: () => mocks,
  getBookshelfProvider: () => mocks.provider
}));

vi.mock('@/api/sources', () => ({
  sourceDownloadLink: mocks.sourceDownloadLink,
  bookPackageLink: mocks.bookPackageLink
}));

vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => mocks.platform }));

vi.mock('@/composables/useFolderStore', () => ({
  useFolderStore: () => ({
    folders: ref(mocks.folders),
    loaded: ref(true),
    fetchFolders: mocks.fetchFolders
  })
}));

vi.mock('@/composables/useBookStore', () => ({
  useBookStore: () => ({ fetchBooks: mocks.fetchBooks })
}));

vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ showToast: vi.fn() })
}));

vi.mock('@/i18n', () => ({ t: (key: string) => key }));

import { ApiError, InterruptedDownloadError } from '@/api/client';
import { ServerUnreachableError } from '@/providers/serverUnreachableError';
import { useBookActions } from './useBookActions';
import { useShelvesStore } from './useShelvesStore';

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Original',
    authors: ['Ada'],
    folders: ['fiction'],
    language: 'en',
    format: 'txt',
    tags: [],
    star: 0,
    ...overrides
  } as Book;
}

describe('useBookActions copy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('copies the book and hands the fresh copy to onCopied', async () => {
    const copy = book({ id: 'book-2', folders: ['notes'] });
    mocks.copyBook.mockResolvedValue(copy);
    const onCopied = vi.fn();

    const actions = useBookActions({ onCopied });
    actions.requestCopy(book());
    await actions.submitCopy('notes');

    expect(mocks.copyBook).toHaveBeenCalledWith('book-1', 'notes');
    expect(onCopied).toHaveBeenCalledWith(copy, 'notes');
    expect(mocks.fetchBooks).toHaveBeenCalled();
    expect(actions.copyTarget.value).toBeNull();
    expect(actions.actionError.value).toBe('');
  });

  it('keeps the book\'s own folder among the copy destinations', () => {
    const actions = useBookActions();
    actions.requestCopy(book({ folders: ['fiction'] }));

    expect(actions.copyFolderOptions.value).toContain('fiction');
  });

  it('keeps the dialog open with an error when the copy fails', async () => {
    mocks.copyBook.mockRejectedValue(new Error('disk full'));
    const onCopied = vi.fn();

    const actions = useBookActions({ onCopied });
    actions.requestCopy(book());
    await actions.submitCopy('notes');

    expect(onCopied).not.toHaveBeenCalled();
    expect(actions.copyTarget.value).not.toBeNull();
    expect(actions.actionError.value).toBe('disk full');
    expect(actions.copying.value).toBe(false);
  });
});

describe('useBookActions open folder', () => {
  const { shelves, selectedShelfID } = useShelvesStore();

  afterEach(() => {
    shelves.value = [];
    selectedShelfID.value = '';
    mocks.platform = { downloadsByLink: true };
  });

  it.each([
    { kind: 'virtual', offered: false },
    { kind: 'local', offered: true }
  ] as const)('offers it on a $kind shelf: $offered', ({ kind, offered }) => {
    mocks.platform = { openBookFolder: vi.fn() };
    shelves.value = [{ id: 'shelf', name: 'Shelf', kind }];
    selectedShelfID.value = 'shelf';

    expect(useBookActions().canOpenBookFolder.value).toBe(offered);
  });
});

function chain(status: TaskStatus, percentage: number): TaskChain {
  return { id: 'chain-1', name: 'book_transfer', title: 'Transfer', status, percentage, tasks: [] };
}

const flush = (): Promise<void> => Promise.resolve().then(() => undefined);

describe('useBookActions transfer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('forwards the chosen destination and reports completion once the chain settles', async () => {
    mocks.transferBook.mockResolvedValue('chain-1');
    mocks.getTaskChain.mockResolvedValue(chain('completed', 100));
    const onTransferred = vi.fn();

    const actions = useBookActions({ onTransferred });
    actions.requestTransfer(book());
    await actions.submitTransfer({ targetShelfId: 'shelf-b', targetFolder: 'notes', mode: 'move' });

    expect(mocks.transferBook).toHaveBeenCalledWith('book-1', 'shelf-b', 'notes', 'move');

    await vi.advanceTimersByTimeAsync(600);
    await flush();

    expect(actions.transferFinished.value).toBe(true);
    expect(actions.transferStatus.value).toBe('completed');
    expect(mocks.fetchBooks).toHaveBeenCalled();
    expect(onTransferred).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'book-1' }),
      'move',
      'completed'
    );
  });

  it('refuses to close while the transfer is still running', async () => {
    mocks.transferBook.mockResolvedValue('chain-1');
    mocks.getTaskChain.mockResolvedValue(chain('running', 40));

    const actions = useBookActions();
    actions.requestTransfer(book());
    await actions.submitTransfer({ targetShelfId: 'shelf-b', targetFolder: '', mode: 'copy' });

    expect(actions.transferring.value).toBe(true);
    actions.cancelTransfer();
    expect(actions.transferTarget.value).not.toBeNull();
  });

  it('does not run the post-transfer side effects when the chain fails', async () => {
    mocks.transferBook.mockResolvedValue('chain-1');
    mocks.getTaskChain.mockResolvedValue(chain('failed', 20));
    const onTransferred = vi.fn();

    const actions = useBookActions({ onTransferred });
    actions.requestTransfer(book());
    await actions.submitTransfer({ targetShelfId: 'shelf-b', targetFolder: '', mode: 'move' });

    await vi.advanceTimersByTimeAsync(600);
    await flush();

    expect(actions.transferStatus.value).toBe('failed');
    expect(onTransferred).not.toHaveBeenCalled();
  });
});

describe('useBookActions download', () => {
  const clicked: { href: string; name: string }[] = [];

  beforeEach(() => {
    clicked.length = 0;
    mocks.platform = { downloadsByLink: true };
    mocks.provider.downloadSource.mockReset();
    mocks.provider.listSources.mockReset();
    mocks.sourceDownloadLink.mockReset();
    URL.createObjectURL = vi.fn(() => 'blob:file');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.getAttribute('href') ?? '', name: this.download });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hands the current source to the browser as a link', async () => {
    mocks.sourceDownloadLink.mockResolvedValue('/api/download');
    mocks.provider.listSources.mockResolvedValue([{ id: 'src', format: 'txt' }, { id: 'newer', format: 'md' }]);

    await useBookActions().downloadBook(book({ current_source: 'src' }));

    expect(mocks.sourceDownloadLink).toHaveBeenCalledWith('book-1', 'src');
    expect(clicked).toEqual([{ href: '/api/download', name: '' }]);
    expect(mocks.provider.downloadSource).not.toHaveBeenCalled();
  });

  it('fetches under the server file name when a link needs a token', async () => {
    mocks.sourceDownloadLink.mockResolvedValue(null);
    mocks.provider.downloadSource.mockResolvedValue({ blob: new Blob(['x']), name: 'Field Notes.epub' });

    await useBookActions().downloadSource('book-1', 'original');

    expect(mocks.provider.downloadSource).toHaveBeenCalledWith('book-1', 'original');
    expect(clicked).toEqual([{ href: 'blob:file', name: 'Field Notes.epub' }]);
  });

  it.each(['', 'gone'])('downloads the newest readable source when the current one is "%s"', async (current) => {
    const saveSourceToFile = vi.fn();
    mocks.platform = { saveSourceToFile };
    mocks.provider.listSources.mockResolvedValue([
      { id: 'old', format: 'txt' }, { id: 'new', format: 'md' }, { id: 'kept', format: 'epub' }
    ]);

    await useBookActions().downloadBook(book({ current_source: current }));

    expect(saveSourceToFile).toHaveBeenCalledWith('book-1', 'new');
    expect(clicked).toEqual([]);
  });

  it.each([
    [[{ id: 'text', format: 'txt' }, { id: 'any', format: 'file' }], 'text'],
    [[{ id: 'any', format: 'file' }, { id: 'kept', format: 'epub' }], 'any']
  ])('prefers a readable source, then a file source, without a current one', async (sources, chosen) => {
    const saveSourceToFile = vi.fn();
    mocks.platform = { saveSourceToFile };
    mocks.provider.listSources.mockResolvedValue(sources);

    await useBookActions().downloadBook(book({ current_source: '' }));

    expect(saveSourceToFile).toHaveBeenCalledWith('book-1', chosen);
  });

  it('saves the whole book by link, by fetch, or through the platform', async () => {
    mocks.bookPackageLink.mockResolvedValueOnce('/api/package.zip').mockResolvedValue(null);
    mocks.provider.downloadBookPackage.mockResolvedValue({ blob: new Blob(['x']), name: 'Dune.bookpkg.zip' });

    await useBookActions().downloadBookPackage('book-1');
    await useBookActions().downloadBookPackage('book-1');
    expect(clicked).toEqual([
      { href: '/api/package.zip', name: '' },
      { href: 'blob:file', name: 'Dune.bookpkg.zip' }
    ]);

    const saveBookPackageToFile = vi.fn();
    mocks.platform = { saveBookPackageToFile };
    await useBookActions().downloadBookPackage('book-1');
    expect(saveBookPackageToFile).toHaveBeenCalledWith('book-1');
    expect(clicked).toHaveLength(2);
  });

  it('says a broken-off download did not finish', async () => {
    mocks.bookPackageLink.mockResolvedValue(null);
    mocks.provider.downloadBookPackage.mockRejectedValue(new InterruptedDownloadError());

    const actions = useBookActions();
    await actions.downloadBookPackage('book-1');

    expect(actions.actionError.value).toBe('bookDetail.errors.downloadInterrupted');
    expect(clicked).toEqual([]);
  });

  it('reports a failed download', async () => {
    mocks.sourceDownloadLink.mockResolvedValue(null);
    mocks.provider.downloadSource.mockRejectedValue(new Error('gone'));

    const actions = useBookActions();
    await actions.downloadSource('book-1', 'src');

    expect(actions.actionError.value).toBe('gone');
    expect(actions.downloading.value).toBe(false);
  });

  it('explains an export of a book that is not downloaded', async () => {
    mocks.provider.listSources.mockRejectedValue(
      new ApiError('raw source text', { status: 503, code: 'BOOK_NOT_DOWNLOADED' })
    );

    const actions = useBookActions();
    await actions.downloadBook(book({ current_source: 'src' }));

    expect(actions.actionError.value).toBe('downloads.detail.notDownloaded');
  });

  it('says the export needs the server when no source is cached', async () => {
    const saveSourceToFile = vi.fn().mockRejectedValue(new ServerUnreachableError(new TypeError('Failed to fetch')));
    mocks.platform = { saveSourceToFile };
    mocks.provider.listSources.mockResolvedValue([]);

    const actions = useBookActions();
    await actions.downloadBook(book({ current_source: 'src' }));

    expect(saveSourceToFile).toHaveBeenCalledWith('book-1', 'src');
    expect(actions.actionError.value).toBe('bookDetail.errors.exportNeedsServer');
  });
});
