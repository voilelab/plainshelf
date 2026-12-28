import { unzipSync } from 'fflate';
import type {
  BookmarkPayload,
  Book,
  BookContent,
  DownloadState,
  PaginatedBooks,
  ReadingProgress,
  TrashedBookListing
} from '@/types/book';
import { fileExtension, isFileFormat, originalFileName, type DownloadedFile, type SourceMeta, type SourcePageList } from '@/types/source';
import type { ComicOverlapReport, FingerprintStatus, SimilarBookPair } from '@/api/books';
import { ApiError, getActiveShelfID, InterruptedDownloadError } from '@/api/client';
import {
  addReadHistory as addLocalReadHistory,
  clearReadHistory as clearLocalReadHistory
} from '@/storage/readHistory';
import { getLocalReadingProgress, saveLocalReadingProgress } from '@/storage/readingProgress';
import { mapWithConcurrency } from '@/utils/concurrency';
import { sanitizeDownloadName } from '@/utils/downloadName';
import { referencedAssetNames } from '@/utils/markdownLineSyntax';
import { currentCacheScopeKey } from './cacheScope';
import { collectReadHistoryBooks } from './readHistoryBooks';
import { VisibleMobileBookCache } from './visibleMobileBookCache';
import type {
  BookshelfReader,
  DownloadedBookEntry,
  ListBooksOptions,
  ShelfRefreshResult
} from './bookshelfProvider';
import {
  downloadedBookFromManifest,
  InMemoryMobileBookCache,
  type MobileBookCache
} from './mobileBookCache';
import { InMemoryMobileCoverCache, type MobileCoverCache } from './mobileCoverCache';
import { ServerBookshelfProvider } from './serverBookshelfProvider';
import {
  isMissingResponseError,
  isServerUnreachableError,
  ServerUnreachableError
} from './serverUnreachableError';

const OFFLINE_BOOK_CACHE_MISS_ERROR = 'Book is not downloaded and the app is offline';
const OFFLINE_SOURCE_CACHE_MISS_ERROR = 'Source is not downloaded and the app is offline';
const OFFLINE_DOWNLOAD_UNAVAILABLE_ERROR = 'Cannot download book while offline';
export const DOWNLOAD_SHELF_CHANGED_ERROR =
  'The shelf changed while the book was downloading; the download was discarded';

const ASSET_DOWNLOAD_CONCURRENCY = 3;

const ASSET_BUNDLE_CHUNK_SIZE = 16;

const defaultIsOnline = (): boolean =>
  typeof navigator === 'undefined' ? true : navigator.onLine;

function imageMimeType(name: string): string {
  const dot = name.lastIndexOf('.');
  switch (dot === -1 ? '' : name.slice(dot).toLowerCase()) {
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    default:
      return '';
  }
}

class ShelfChangedError extends Error {
  constructor() {
    super(DOWNLOAD_SHELF_CHANGED_ERROR);
  }
}

function assertShelfUnchanged(scope: string): void {
  if (currentCacheScopeKey() !== scope) throw new ShelfChangedError();
}

interface SourceAssets {
  sourceId: string;
  names: string[];
}

interface SourceText {
  sourceId: string;
  content: string;
}

function byteSize(text: string): number {
  return new Blob([text]).size;
}

function presentPageNames(pageList: SourcePageList): string[] {
  return [...new Set(pageList.pages.filter((page) => !page.missing).map((page) => page.name))];
}

function exportExtension(source: SourceMeta, content: string): string {
  switch (source.format) {
    case 'file':
      return fileExtension(originalFileName(content) ?? '');
    case 'images':
      return '.cbz';
    case 'md':
    case 'pdf':
    case 'epub':
    case 'cbz':
      return `.${source.format}`;
    default:
      return '.txt';
  }
}

function textSourceAssets(
  book: Book,
  sources: SourceMeta[],
  texts: SourceText[]
): { markdown: SourceAssets[]; originals: SourceAssets[] } {
  const format = sources.find((source) => source.id === book.current_source)?.format ?? book.format ?? 'txt';
  const current = book.current_source
    ? texts.filter(({ sourceId }) => sourceId === book.current_source)
    : texts;
  switch (format) {
    case 'md':
      return {
        markdown: current.map(({ sourceId, content }) => ({ sourceId, names: referencedAssetNames(content) })),
        originals: []
      };
    case 'pdf':
    case 'file':
      return {
        markdown: [],
        originals: current.map(({ sourceId, content }) => {
          const name = originalFileName(content);
          if (!name) throw new Error(`Source ${sourceId} names no original file`);
          return { sourceId, names: [name] };
        })
      };
    default:
      return { markdown: [], originals: [] };
  }
}

export class MobileBookshelfProvider implements BookshelfReader {
  private readonly coverUrlCache = new Map<string, string>();

  private readonly cache: MobileBookCache;

  constructor(
    private readonly remote: BookshelfReader = new ServerBookshelfProvider(),
    cache: MobileBookCache = new InMemoryMobileBookCache(),
    private readonly isOnline: () => boolean = defaultIsOnline,
    private readonly coverCache: MobileCoverCache = new InMemoryMobileCoverCache()
  ) {
    this.cache = new VisibleMobileBookCache(
      cache,
      () => this.filtersNsfwOnDevice(),
      () => this.remote.localNsfwMarks?.() ?? Promise.resolve(null)
    );
  }

  async listBooks(page = 1, pageSize = 20, options?: ListBooksOptions): Promise<PaginatedBooks> {
    if (this.isOnline()) {
      let remoteBooks: PaginatedBooks;
      try {
        remoteBooks = await this.remote.listBooks(page, pageSize, options);
      } catch (err) {
        if (!isServerUnreachableError(err)) {
          throw err;
        }
        return this.listBooksFromCache(page, pageSize);
      }
      const items = await Promise.all(remoteBooks.items.map((book) => this.annotateDownloadState(book)));
      return { ...remoteBooks, items };
    }

    return this.listBooksFromCache(page, pageSize);
  }

  private async listBooksFromCache(page: number, pageSize: number): Promise<PaginatedBooks> {
    const downloaded = await this.cache.listDownloadedBooks();
    const start = Math.max(0, (page - 1) * pageSize);
    const pageItems = downloaded.slice(start, start + pageSize);
    const items = await Promise.all(pageItems.map((book) => this.applyCachedCover(book)));

    return {
      items,
      total: downloaded.length,
      page,
      pageSize,
      downloaded_only: true
    };
  }

  async getBook(bookId: string): Promise<Book> {
    if (this.isOnline()) {
      let remoteBook: Book;
      try {
        remoteBook = await this.remote.getBook(bookId);
      } catch (err) {
        if (!isServerUnreachableError(err)) {
          throw err;
        }
        const cached = await this.cache.getCachedBook(bookId);
        if (cached) {
          return this.applyCachedCover(cached);
        }
        throw err;
      }
      return this.annotateDownloadState(remoteBook);
    }

    const cached = await this.cache.getCachedBook(bookId);
    if (cached) {
      return this.applyCachedCover(cached);
    }

    throw new Error(OFFLINE_BOOK_CACHE_MISS_ERROR);
  }

  async getBookContent(bookId: string): Promise<BookContent> {
    const cached = await this.cache.getCachedBookContent(bookId);
    if (cached) {
      return cached;
    }

    if (this.isOnline()) {
      return this.remote.getBookContent(bookId);
    }

    throw new Error(OFFLINE_BOOK_CACHE_MISS_ERROR);
  }

  listFolderMeta() {
    return this.remote.listFolderMeta?.() ?? Promise.resolve({icons: [], folders: {}});
  }

  listFolders(): Promise<string[]> {
    return this.remote.listFolders();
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

  async getBookCover(bookId: string): Promise<Blob> {
    const cached = await this.cache.getCachedCover(bookId);
    if (cached) {
      return cached;
    }

    const persisted = await this.coverCache.getCover(bookId);
    if (persisted) {
      return persisted;
    }

    const blob = await this.remote.getBookCover(bookId);
    this.coverCache.setCover(bookId, blob).catch((err) => {
      console.warn(`Failed to persist cover cache for book ${bookId}.`, err);
    });
    return blob;
  }

  getBookCoverUrl(bookId: string, cacheKey?: number): string {
    return this.remote.getBookCoverUrl(bookId, cacheKey);
  }

  filtersNsfwOnDevice(): boolean {
    return this.remote.filtersNsfwOnDevice?.() ?? false;
  }

  getDuplicateBookGroups(): Promise<string[][]> {
    return this.remote.getDuplicateBookGroups();
  }

  getSimilarBookPairs(floor?: number, confirm?: boolean): Promise<SimilarBookPair[]> {
    return this.remote.getSimilarBookPairs(floor, confirm);
  }

  getFingerprintStatus(): Promise<FingerprintStatus> {
    return this.remote.getFingerprintStatus();
  }

  getComicOverlaps(): Promise<ComicOverlapReport> {
    return this.remote.getComicOverlaps();
  }

  listTrashedBooks(): Promise<TrashedBookListing> {
    return this.remote.listTrashedBooks();
  }

  async refreshShelf(): Promise<ShelfRefreshResult | void> {
    return this.remote.refreshShelf?.();
  }

  async listSources(bookId: string): Promise<SourceMeta[]> {
    if (this.isOnline()) {
      try {
        return await this.remote.listSources(bookId);
      } catch (err) {
        if (!isServerUnreachableError(err)) {
          throw err;
        }
        return this.cache.listCachedSources(bookId);
      }
    }

    return this.cache.listCachedSources(bookId);
  }

  async getSource(bookId: string, sourceId: string): Promise<SourceMeta> {
    if (this.isOnline()) {
      try {
        return await this.remote.getSource(bookId, sourceId);
      } catch (err) {
        if (!isServerUnreachableError(err)) {
          throw err;
        }
        const cached = await this.cache.getCachedSource(bookId, sourceId);
        if (cached) {
          return cached;
        }
        throw err;
      }
    }

    const cached = await this.cache.getCachedSource(bookId, sourceId);
    if (cached) {
      return cached;
    }

    throw new Error(OFFLINE_SOURCE_CACHE_MISS_ERROR);
  }

  async getSourceContent(bookId: string, sourceId: string): Promise<string> {
    const cached = await this.cache.getCachedSourceContent(bookId, sourceId);
    if (cached !== null) {
      return cached;
    }

    if (this.isOnline()) {
      return this.remote.getSourceContent(bookId, sourceId);
    }

    throw new Error(OFFLINE_SOURCE_CACHE_MISS_ERROR);
  }

  async getSourcePages(bookId: string, sourceId: string): Promise<SourcePageList> {
    const cached = await this.cache.getCachedSource(bookId, sourceId);
    if (cached?.page_list) return cached.page_list;
    if (this.isOnline()) return this.remote.getSourcePages(bookId, sourceId);
    throw new Error(OFFLINE_SOURCE_CACHE_MISS_ERROR);
  }

  async getSourceAsset(bookId: string, sourceId: string, name: string): Promise<Blob> {
    const cached = await this.cache.getCachedAsset(bookId, sourceId, name);
    if (cached) {
      return cached;
    }

    if (this.isOnline()) {
      return this.remote.getSourceAsset(bookId, sourceId, name);
    }

    throw new Error(OFFLINE_SOURCE_CACHE_MISS_ERROR);
  }

  async downloadSource(bookId: string, sourceId: string): Promise<DownloadedFile> {
    if (this.isOnline()) {
      try {
        return await this.remote.downloadSource(bookId, sourceId);
      } catch (err) {
        if (!isServerUnreachableError(err)) throw err;
        const cached = await this.cachedSourceFile(bookId, sourceId);
        if (cached) return cached;
        throw isMissingResponseError(err) ? new ServerUnreachableError(err) : err;
      }
    }

    const cached = await this.cachedSourceFile(bookId, sourceId);
    if (cached) return cached;
    throw new ServerUnreachableError();
  }

  async downloadBookPackage(bookId: string): Promise<DownloadedFile> {
    if (!this.isOnline()) throw new ServerUnreachableError();
    try {
      return await this.remote.downloadBookPackage(bookId);
    } catch (err) {
      if (err instanceof InterruptedDownloadError || !isMissingResponseError(err)) throw err;
      throw new ServerUnreachableError(err);
    }
  }

  private async cachedSourceFile(bookId: string, sourceId: string): Promise<DownloadedFile | null> {
    const [book, source, content] = await Promise.all([
      this.cache.getCachedBook(bookId),
      this.cache.getCachedSource(bookId, sourceId),
      this.cache.getCachedSourceContent(bookId, sourceId)
    ]);
    if (!book || !source || content === null || source.format === 'images') return null;

    const extension = exportExtension(source, content);
    const title = sanitizeDownloadName(book.title || book.id);
    const sharesName = sourceId !== book.current_source
      && (await this.cachedExportExtensions(bookId, sourceId)).includes(extension.toLowerCase());
    const name = `${title}${sharesName ? ` (${sourceId})` : ''}${extension}`;
    if (isFileFormat(source.format)) {
      const original = originalFileName(content);
      if (!original) return null;
      const blob = await this.cache.getCachedAsset(bookId, sourceId, original);
      return blob && { blob, name };
    }
    if (source.format === 'md' && referencedAssetNames(content).length > 0) return null;
    return {
      blob: new Blob([content], { type: 'text/plain;charset=utf-8' }),
      name
    };
  }

  private async cachedExportExtensions(bookId: string, exceptSourceId: string): Promise<string[]> {
    const others = (await this.cache.listCachedSources(bookId)).filter(({ id }) => id !== exceptSourceId);
    return Promise.all(others.map(async (source) => {
      const content = source.format === 'file' ? await this.cache.getCachedSourceContent(bookId, source.id) : null;
      return exportExtension(source, content ?? '').toLowerCase();
    }));
  }

  async getSourceAssetsBundle(bookId: string, sourceId: string, names: string[]): Promise<Blob> {
    if (this.isOnline()) {
      return this.remote.getSourceAssetsBundle(bookId, sourceId, names);
    }

    throw new Error(OFFLINE_SOURCE_CACHE_MISS_ERROR);
  }

  getPersistedShelfID(): string {
    return getActiveShelfID();
  }

  async getDownloadState(bookId: string): Promise<DownloadState> {
    return this.cache.getDownloadState(bookId);
  }

  async downloadBook(bookId: string): Promise<void> {
    if (!this.isOnline()) {
      throw new Error(OFFLINE_DOWNLOAD_UNAVAILABLE_ERROR);
    }

    const scope = currentCacheScopeKey();

    const [book, sources, bookContent] = await Promise.all([
      this.remote.getBook(bookId),
      this.remote.listSources(bookId),
      this.remote.getBookContent(bookId)
    ]);
    const sourceTexts = await Promise.all(
      sources.map(async (source) => ({
        sourceId: source.id,
        content: await this.remote.getSourceContent(bookId, source.id)
      }))
    );
    const coverBlob = book.cover ? await this.fetchCoverOrNull(bookId) : null;
    assertShelfUnchanged(scope);

    const pageAssets = await this.fetchPageAssets(bookId, sources);
    assertShelfUnchanged(scope);

    const { markdown, originals } = textSourceAssets(book, sources, sourceTexts);
    const assetsSize = await this.storeSourceAssets(bookId, scope, markdown, false)
      + await this.storeSourceAssets(bookId, scope, pageAssets, true)
      + await this.storeSourceAssetsPerFile(bookId, scope, originals, true);
    assertShelfUnchanged(scope);

    const contentSize = byteSize(bookContent.content);
    const sourcesSize = sourceTexts.reduce((total, { content }) => total + byteSize(content), 0);
    const coverSize = coverBlob?.size ?? 0;

    await this.cache.saveCachedBookContent(bookId, bookContent);
    await Promise.all(
      sourceTexts.map(({ sourceId, content }) =>
        this.cache.saveCachedSourceContent(bookId, sourceId, content)
      )
    );
    if (coverBlob) {
      await this.cache.saveCachedCover(bookId, coverBlob);
    }
    await this.cache.saveDownloadedBook({
      book,
      sources,
      downloaded_at: new Date().toISOString(),
      local_version: book.local_version,
      remote_version: book.remote_version,
      size_bytes: contentSize + sourcesSize + coverSize + assetsSize,
      size_breakdown: {
        content: contentSize,
        sources: sourcesSize,
        cover: coverSize,
        assets: assetsSize
      }
    });
  }

  private async fetchCoverOrNull(bookId: string): Promise<Blob | null> {
    try {
      return await this.remote.getBookCover(bookId);
    } catch (err) {
      console.warn(`Failed to download cover for book ${bookId}; continuing without it.`, err);
      return null;
    }
  }

  private async fetchPageAssets(bookId: string, sources: SourceMeta[]): Promise<SourceAssets[]> {
    return Promise.all(
      sources
        .filter((source) => source.format === 'images')
        .map(async (source) => {
          source.page_list = await this.remote.getSourcePages(bookId, source.id);
          return { sourceId: source.id, names: presentPageNames(source.page_list) };
        })
    );
  }

  private async storeSourceAssets(
    bookId: string,
    scope: string,
    sourceAssets: SourceAssets[],
    requireComplete: boolean
  ): Promise<number> {
    if (!sourceAssets.some((source) => source.names.length)) return 0;
    try {
      return await this.storeSourceAssetsViaBundle(bookId, scope, sourceAssets, requireComplete);
    } catch (err) {
      if (err instanceof ShelfChangedError) throw err;
      console.warn(
        `Asset bundle download failed for book ${bookId}; falling back to per-file fetches.`,
        err
      );
    }

    return this.storeSourceAssetsPerFile(bookId, scope, sourceAssets, requireComplete);
  }

  private async storeSourceAssetsPerFile(
    bookId: string,
    scope: string,
    sourceAssets: SourceAssets[],
    requireComplete: boolean
  ): Promise<number> {
    const pending = sourceAssets.flatMap(({ sourceId, names }) =>
      names.map((name) => ({ sourceId, name }))
    );

    let stored = 0;
    await mapWithConcurrency(pending, ASSET_DOWNLOAD_CONCURRENCY, async ({ sourceId, name }) => {
      try {
        const blob = await this.remote.getSourceAsset(bookId, sourceId, name);
        const size = await this.saveAsset(bookId, scope, sourceId, name, blob);
        stored += size;
      } catch (err) {
        if (requireComplete || err instanceof ShelfChangedError) throw err;
        console.warn(`Failed to store illustration ${name} for book ${bookId}.`, err);
      }
    });

    return stored;
  }

  private async storeSourceAssetsViaBundle(
    bookId: string,
    scope: string,
    sourceAssets: SourceAssets[],
    requireComplete: boolean
  ): Promise<number> {
    let stored = 0;

    for (const { sourceId, names } of sourceAssets) {
      for (let offset = 0; offset < names.length; offset += ASSET_BUNDLE_CHUNK_SIZE) {
        const chunk = names.slice(offset, offset + ASSET_BUNDLE_CHUNK_SIZE);
        stored += await this.storeAssetChunkViaBundle(bookId, scope, sourceId, chunk, requireComplete);
      }
    }

    return stored;
  }

  private async storeAssetChunkViaBundle(
    bookId: string,
    scope: string,
    sourceId: string,
    names: string[],
    requireComplete: boolean
  ): Promise<number> {
    const zipBlob = await this.remote.getSourceAssetsBundle(bookId, sourceId, names);
    const archive = new Uint8Array(await zipBlob.arrayBuffer());

    let stored = 0;
    for (const name of names) {
      const bytes = unzipSync(archive, { filter: (file) => file.name === name })[name];
      if (!bytes) {
        if (requireComplete) throw new Error(`Asset missing from bundle: ${name}`);
        continue;
      }
      try {
        const blob = new Blob([bytes], { type: imageMimeType(name) });
        const size = await this.saveAsset(bookId, scope, sourceId, name, blob);
        stored += size;
      } catch (err) {
        if (requireComplete || err instanceof ShelfChangedError) throw err;
        console.warn(`Failed to store illustration ${name} for book ${bookId}.`, err);
      }
    }

    return stored;
  }

  private async saveAsset(
    bookId: string,
    scope: string,
    sourceId: string,
    name: string,
    blob: Blob
  ): Promise<number> {
    assertShelfUnchanged(scope);
    await this.cache.saveCachedAsset(bookId, sourceId, name, blob);
    return blob.size;
  }

  async removeDownload(bookId: string): Promise<void> {
    this.invalidateCoverUrl(bookId);
    await this.cache.removeDownloadedBook(bookId);
  }

  async listDownloadedBookEntries(): Promise<DownloadedBookEntry[]> {
    const manifests = await this.cache.listDownloadedManifests();
    return Promise.all(
      manifests.map(async (manifest) => ({
        book: await this.applyCachedCover(downloadedBookFromManifest(manifest)),
        sizeBytes: manifest.size_bytes ?? 0,
        downloadedAt: manifest.downloaded_at
      }))
    );
  }

  private async annotateDownloadState(book: Book): Promise<Book> {
    const cached = await this.cache.getCachedBook(book.id);
    if (!cached) {
      return { ...book, download_state: 'not_downloaded' };
    }

    return {
      ...book,
      download_state: await this.cache.getDownloadState(book.id),
      downloaded_at: cached.downloaded_at,
      local_version: cached.local_version,
      remote_version: book.remote_version ?? cached.remote_version
    };
  }

  private coverUrlKey(bookId: string): string {
    return `${currentCacheScopeKey()}\n${bookId}`;
  }

  private invalidateCoverUrl(bookId: string): void {
    const key = this.coverUrlKey(bookId);
    const cachedUrl = this.coverUrlCache.get(key);
    if (cachedUrl) {
      URL.revokeObjectURL(cachedUrl);
      this.coverUrlCache.delete(key);
    }
  }

  private async applyCachedCover(book: Book): Promise<Book> {
    const key = this.coverUrlKey(book.id);
    let url = this.coverUrlCache.get(key);
    if (!url) {
      const blob = await this.cache.getCachedCover(book.id);
      if (!blob) {
        return book;
      }
      url = URL.createObjectURL(blob);
      this.coverUrlCache.set(key, url);
    }

    return { ...book, cover_url: url };
  }
}
