import type { BookTransferMode, ComicOverlapReport, FingerprintStatus, ListBooksOptions, SimilarBookPair } from '@/api/books';
import type { FolderChangeOptions, FolderMetaListing } from '@/api/folders';
import type {
  BookmarkPayload,
  Book,
  BookCreateRequest,
  BookContent,
  BookUpdateRequest,
  DownloadState,
  NsfwMarks,
  PaginatedBooks,
  ReadingProgress,
  TrashedBookListing
} from '@/types/book';
import type { CreateSourceOptions, DeriveSourceOptions, DownloadedFile, PageDirection, SourceMeta, SourcePageList } from '@/types/source';
import type { BookBatchRequest, TaskChain } from '@/types/task';

export type { DownloadState } from '@/types/book';
export type { ListBooksOptions } from '@/api/books';

export interface DownloadedBookEntry {
  book: Book;
  sizeBytes: number;
  downloadedAt: string;
}

export interface ShelfRefreshResult {
  bookCount: number;
  folderCount: number;
}

export interface BookshelfReader {
  listBooks(page?: number, pageSize?: number, options?: ListBooksOptions): Promise<PaginatedBooks>;
  getBook(bookId: string): Promise<Book>;

  getBookContent(bookId: string): Promise<BookContent>;

  getReadProgress(bookId: string): Promise<ReadingProgress>;
  saveReadProgress(bookId: string, progress: BookmarkPayload): Promise<void>;
  addReadHistory(bookId: string): Promise<void>;
  listReadHistoryBooks(): Promise<Book[]>;
  clearReadHistory(): Promise<void>;

  getBookCover(bookId: string): Promise<Blob>;
  getBookCoverUrl(bookId: string, cacheKey?: number): string;

  filtersNsfwOnDevice?(): boolean;

  localNsfwMarks?(): Promise<ReadonlyMap<string, NsfwMarks> | null>;

  getDuplicateBookGroups(): Promise<string[][]>;
  getSimilarBookPairs(floor?: number, confirm?: boolean): Promise<SimilarBookPair[]>;
  getFingerprintStatus(): Promise<FingerprintStatus>;
  getComicOverlaps(): Promise<ComicOverlapReport>;
  listTrashedBooks(): Promise<TrashedBookListing>;

  listFolders(): Promise<string[]>;

  listFolderMeta?(): Promise<FolderMetaListing>;

  listSources(bookId: string): Promise<SourceMeta[]>;
  getSource(bookId: string, sourceId: string): Promise<SourceMeta>;
  getSourcePages(bookId: string, sourceId: string): Promise<SourcePageList>;
  getSourceContent(bookId: string, sourceId: string): Promise<string>;

  downloadSource(bookId: string, sourceId: string): Promise<DownloadedFile>;
  downloadBookPackage(bookId: string): Promise<DownloadedFile>;

  getSourceAsset(bookId: string, sourceId: string, name: string): Promise<Blob>;

  getSourceAssetsBundle(bookId: string, sourceId: string, names: string[]): Promise<Blob>;

  refreshShelf?(): Promise<ShelfRefreshResult | void>;

  getPersistedShelfID?(): string;

  downloadBook?(bookId: string): Promise<void>;
  removeDownload?(bookId: string): Promise<void>;
  getDownloadState?(bookId: string): Promise<DownloadState>;
  listDownloadedBookEntries?(): Promise<DownloadedBookEntry[]>;
}

export interface BookshelfWriter {
  readonly writable: true;

  updateBook(bookId: string, payload: BookUpdateRequest): Promise<Book>;
  updateBookFolder(bookId: string, folder: string): Promise<void>;
  copyBook(bookId: string, folder: string): Promise<Book>;
  deleteBook(bookId: string): Promise<void>;

  listShelfFolders(shelfID: string): Promise<string[]>;
  transferBook(
    bookId: string,
    targetShelfID: string,
    targetFolder: string,
    mode: BookTransferMode
  ): Promise<string>;
  transferFolder(
    sourceFolder: string,
    targetShelfID: string,
    targetFolder: string,
    mode: BookTransferMode,
    options?: FolderChangeOptions
  ): Promise<string>;

  createFolder(folderPath: string): Promise<void>;
  renameFolder(folderPath: string, nextName: string, options?: FolderChangeOptions): Promise<void>;
  moveFolder(folderPath: string, targetFolder: string, options?: FolderChangeOptions): Promise<void>;
  deleteFolder(folderPath: string): Promise<void>;
  setFolderIcon(folderPath: string, icon: string, version: string): Promise<void>;
  setFolderSortKey(folderPath: string, sortKey: number, version: string, shelfID: string): Promise<void>;

  importBook(payload: BookCreateRequest): Promise<Book>;
  uploadBookCover(bookId: string, file: File): Promise<void>;
  uploadBookCoverBlob(bookId: string, blob: Blob): Promise<void>;
  deleteBookCover(bookId: string): Promise<void>;

  restoreTrashedBook(bookId: string): Promise<void>;
  deleteTrashedBook(bookId: string): Promise<void>;
  emptyTrash(): Promise<string>;

  startBookBatch(request: BookBatchRequest): Promise<string>;
  refreshContentStats(): Promise<string>;
  startFingerprintSources(force?: boolean): Promise<string>;
  startHashComicPages(): Promise<string>;
  getTaskChain(taskChainId: string): Promise<TaskChain>;

  createSource(bookId: string, options?: CreateSourceOptions): Promise<SourceMeta>;
  deriveSource(bookId: string, sourceId: string, options?: DeriveSourceOptions): Promise<SourceMeta>;
  deleteSource(bookId: string, sourceId: string): Promise<void>;
  deleteSourceComment(bookId: string, sourceId: string): Promise<void>;
  setCurrentSource(bookId: string, sourceId: string): Promise<void>;
  updateSourceContent(bookId: string, sourceId: string, content: string): Promise<void>;
  fetchExternalImage(bookId: string, sourceId: string, url: string, signal?: AbortSignal): Promise<Blob>;
  putSourceAsset(bookId: string, sourceId: string, name: string, image: Blob): Promise<void>;
  deleteSourceAsset(bookId: string, sourceId: string, name: string): Promise<void>;
  refreshSourceMeta(bookId: string, sourceId: string): Promise<SourceMeta>;
  replaceSourcePages(bookId: string, sourceId: string, md5Hash: string, names: string[]): Promise<SourcePageList>;
  insertSourcePage(bookId: string, sourceId: string, md5Hash: string, position: number, image: Blob): Promise<SourcePageList>;
  deleteSourcePage(bookId: string, sourceId: string, md5Hash: string, name: string): Promise<SourcePageList>;
  setSourcePageDirection(bookId: string, sourceId: string, direction: PageDirection): Promise<SourceMeta>;
}

export type WritableBookshelfProvider = BookshelfReader & BookshelfWriter;

export type BookshelfProvider = BookshelfReader & Partial<BookshelfWriter>;
