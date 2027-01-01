import {
  copyBook,
  deleteBook,
  deleteBookCover,
  deleteTrashedBook,
  emptyTrash,
  getBook,
  getBookContent,
  getBookCover,
  getBookCoverUrl,
  getDuplicateBookGroups,
  getFingerprintStatus,
  getComicOverlaps,
  startHashComicPages,
  getSimilarBookPairs,
  importBook,
  listBooks,
  listTrashedBooks,
  refreshContentStats,
  startFingerprintSources,
  restoreTrashedBook,
  transferBook,
  updateBook,
  updateBookFolder,
  uploadBookCover,
  uploadBookCoverBlob
} from '@/api/books';
import {
  createSource,
  deleteSource,
  deriveSource,
  deleteSourceAsset,
  deleteSourceComment,
  deleteSourcePage,
  fetchExternalImage,
  getSource,
  downloadBookPackage,
  downloadSource,
  getSourceAsset,
  getSourceAssetsBundle,
  getSourceContent,
  getSourcePages,
  insertSourcePage,
  listSource,
  putSourceAsset,
  refreshSourceMeta,
  replaceSourcePages,
  setCurrentSource,
  setSourcePageDirection,
  updateSourceContent
} from '@/api/sources';
import {
  createFolder,
  deleteFolder,
  type FolderChangeOptions,
  type FolderMetaListing,
  getFolderMeta,
  getFolders,
  moveFolder,
  renameFolder,
  setFolderIcon,
  setFolderSortKey,
  transferFolder
} from '@/api/folders';
import { sortFolderPaths } from '@/utils/folders';
import { rescanShelf } from '@/api/shelves';
import { getTaskChain } from '@/api/taskchains';
import { startBookBatch } from '@/api/bookBatches';
import {
  addReadHistory as addLocalReadHistory,
  clearReadHistory as clearLocalReadHistory
} from '@/storage/readHistory';
import {
  getLocalReadingProgress,
  saveLocalReadingProgress
} from '@/storage/readingProgress';
import { collectReadHistoryBooks } from './readHistoryBooks';
import type {
  BookmarkPayload,
  Book,
  BookCreateRequest,
  BookContent,
  BookUpdateRequest,
  PaginatedBooks,
  ReadingProgress,
  TrashedBookListing
} from '@/types/book';
import type { BookTransferMode, ComicOverlapReport, FingerprintStatus, SimilarBookPair } from '@/api/books';
import type { CreateSourceOptions, DeriveSourceOptions, DownloadedFile, PageDirection, SourceMeta, SourcePageList } from '@/types/source';
import type { BookBatchRequest, TaskChain } from '@/types/task';
import type {
  BookshelfReader,
  BookshelfWriter,
  ListBooksOptions,
  ShelfRefreshResult
} from './bookshelfProvider';

export class ServerBookshelfProvider implements BookshelfReader, BookshelfWriter {
  readonly writable = true as const;

  listBooks(page?: number, pageSize?: number, options?: ListBooksOptions): Promise<PaginatedBooks> {
    return listBooks(page, pageSize, options);
  }

  getBook(bookId: string): Promise<Book> {
    return getBook(bookId);
  }

  updateBook(bookId: string, payload: BookUpdateRequest): Promise<Book> {
    return updateBook(bookId, payload);
  }

  updateBookFolder(bookId: string, folder: string): Promise<void> {
    return updateBookFolder(bookId, folder);
  }

  copyBook(bookId: string, folder: string): Promise<Book> {
    return copyBook(bookId, folder);
  }

  async listShelfFolders(shelfID: string): Promise<string[]> {
    const folders = await getFolders(shelfID);
    try {
      return sortFolderPaths(folders, (await getFolderMeta(shelfID)).folders);
    } catch {
      return folders;
    }
  }

  transferBook(
    bookId: string,
    targetShelfID: string,
    targetFolder: string,
    mode: BookTransferMode
  ): Promise<string> {
    return transferBook(bookId, targetShelfID, targetFolder, mode);
  }

  transferFolder(
    sourceFolder: string,
    targetShelfID: string,
    targetFolder: string,
    mode: BookTransferMode,
    options?: FolderChangeOptions
  ): Promise<string> {
    return transferFolder(sourceFolder, targetShelfID, targetFolder, mode, options);
  }

  createFolder(folderPath: string): Promise<void> {
    return createFolder(folderPath);
  }

  renameFolder(folderPath: string, nextName: string, options?: FolderChangeOptions): Promise<void> {
    return renameFolder(folderPath, nextName, options);
  }

  moveFolder(folderPath: string, targetFolder: string, options?: FolderChangeOptions): Promise<void> {
    return moveFolder(folderPath, targetFolder, options);
  }

  deleteFolder(folderPath: string): Promise<void> {
    return deleteFolder(folderPath);
  }

  setFolderIcon(folderPath: string, icon: string, version: string): Promise<void> {
    return setFolderIcon(folderPath, icon, version);
  }

  setFolderSortKey(folderPath: string, sortKey: number, version: string, shelfID: string): Promise<void> {
    return setFolderSortKey(folderPath, sortKey, version, shelfID);
  }

  deleteBook(bookId: string): Promise<void> {
    return deleteBook(bookId);
  }

  getBookContent(bookId: string): Promise<BookContent> {
    return getBookContent(bookId);
  }

  getReadProgress(bookId: string): Promise<ReadingProgress> {
    return getLocalReadingProgress(bookId);
  }

  saveReadProgress(bookId: string, progress: BookmarkPayload): Promise<void> {
    return saveLocalReadingProgress(bookId, progress);
  }

  addReadHistory(bookId: string): Promise<void> {
    return addLocalReadHistory(bookId);
  }

  listReadHistoryBooks(): Promise<Book[]> {
    return collectReadHistoryBooks((page, pageSize) => this.listBooks(page, pageSize));
  }

  clearReadHistory(): Promise<void> {
    return clearLocalReadHistory();
  }

  importBook(payload: BookCreateRequest): Promise<Book> {
    return importBook(payload);
  }

  uploadBookCover(bookId: string, file: File): Promise<void> {
    return uploadBookCover(bookId, file);
  }

  uploadBookCoverBlob(bookId: string, blob: Blob): Promise<void> {
    return uploadBookCoverBlob(bookId, blob);
  }

  getBookCover(bookId: string): Promise<Blob> {
    return getBookCover(bookId);
  }

  getBookCoverUrl(bookId: string, cacheKey?: number): string {
    return getBookCoverUrl(bookId, cacheKey);
  }

  deleteBookCover(bookId: string): Promise<void> {
    return deleteBookCover(bookId);
  }

  getDuplicateBookGroups(): Promise<string[][]> {
    return getDuplicateBookGroups();
  }

  getSimilarBookPairs(floor?: number, confirm?: boolean): Promise<SimilarBookPair[]> {
    return getSimilarBookPairs(floor, confirm);
  }

  getFingerprintStatus(): Promise<FingerprintStatus> {
    return getFingerprintStatus();
  }

  getComicOverlaps(): Promise<ComicOverlapReport> {
    return getComicOverlaps();
  }

  listTrashedBooks(): Promise<TrashedBookListing> {
    return listTrashedBooks();
  }

  restoreTrashedBook(bookId: string): Promise<void> {
    return restoreTrashedBook(bookId);
  }

  deleteTrashedBook(bookId: string): Promise<void> {
    return deleteTrashedBook(bookId);
  }

  emptyTrash(): Promise<string> {
    return emptyTrash();
  }

  getTaskChain(taskChainId: string): Promise<TaskChain> {
    return getTaskChain(taskChainId);
  }

  startBookBatch(request: BookBatchRequest): Promise<string> {
    return startBookBatch(request);
  }

  refreshContentStats(): Promise<string> {
    return refreshContentStats();
  }

  startFingerprintSources(force?: boolean): Promise<string> {
    return startFingerprintSources(force);
  }

  startHashComicPages(): Promise<string> {
    return startHashComicPages();
  }

  listFolders(): Promise<string[]> {
    return getFolders();
  }

  listFolderMeta(): Promise<FolderMetaListing> {
    return getFolderMeta();
  }

  listSources(bookId: string): Promise<SourceMeta[]> {
    return listSource(bookId);
  }

  getSource(bookId: string, sourceId: string): Promise<SourceMeta> {
    return getSource(bookId, sourceId);
  }

  getSourcePages(bookId: string, sourceId: string): Promise<SourcePageList> {
    return getSourcePages(bookId, sourceId);
  }

  getSourceContent(bookId: string, sourceId: string): Promise<string> {
    return getSourceContent(bookId, sourceId);
  }

  downloadSource(bookId: string, sourceId: string): Promise<DownloadedFile> {
    return downloadSource(bookId, sourceId);
  }

  downloadBookPackage(bookId: string): Promise<DownloadedFile> {
    return downloadBookPackage(bookId);
  }

  getSourceAsset(bookId: string, sourceId: string, name: string): Promise<Blob> {
    return getSourceAsset(bookId, sourceId, name);
  }

  getSourceAssetsBundle(bookId: string, sourceId: string, names: string[]): Promise<Blob> {
    return getSourceAssetsBundle(bookId, sourceId, names);
  }

  createSource(bookId: string, options?: CreateSourceOptions): Promise<SourceMeta> {
    return createSource(bookId, options);
  }

  deriveSource(bookId: string, sourceId: string, options?: DeriveSourceOptions): Promise<SourceMeta> {
    return deriveSource(bookId, sourceId, options);
  }

  deleteSource(bookId: string, sourceId: string): Promise<void> {
    return deleteSource(bookId, sourceId);
  }

  deleteSourceComment(bookId: string, sourceId: string): Promise<void> {
    return deleteSourceComment(bookId, sourceId);
  }

  setCurrentSource(bookId: string, sourceId: string): Promise<void> {
    return setCurrentSource(bookId, sourceId);
  }

  updateSourceContent(bookId: string, sourceId: string, content: string): Promise<void> {
    return updateSourceContent(bookId, sourceId, content);
  }

  fetchExternalImage(bookId: string, sourceId: string, url: string, signal?: AbortSignal): Promise<Blob> {
    return fetchExternalImage(bookId, sourceId, url, signal);
  }

  putSourceAsset(bookId: string, sourceId: string, name: string, image: Blob): Promise<void> {
    return putSourceAsset(bookId, sourceId, name, image);
  }

  deleteSourceAsset(bookId: string, sourceId: string, name: string): Promise<void> {
    return deleteSourceAsset(bookId, sourceId, name);
  }

  refreshSourceMeta(bookId: string, sourceId: string): Promise<SourceMeta> {
    return refreshSourceMeta(bookId, sourceId);
  }

  replaceSourcePages(bookId: string, sourceId: string, md5Hash: string, names: string[]): Promise<SourcePageList> {
    return replaceSourcePages(bookId, sourceId, md5Hash, names);
  }

  insertSourcePage(bookId: string, sourceId: string, md5Hash: string, position: number, image: Blob): Promise<SourcePageList> {
    return insertSourcePage(bookId, sourceId, md5Hash, position, image);
  }

  deleteSourcePage(bookId: string, sourceId: string, md5Hash: string, name: string): Promise<SourcePageList> {
    return deleteSourcePage(bookId, sourceId, md5Hash, name);
  }

  setSourcePageDirection(bookId: string, sourceId: string, direction: PageDirection): Promise<SourceMeta> {
    return setSourcePageDirection(bookId, sourceId, direction);
  }


  refreshShelf(): Promise<ShelfRefreshResult> {
    return rescanShelf();
  }
}
