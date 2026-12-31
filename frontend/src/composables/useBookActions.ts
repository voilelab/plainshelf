import { sortFolderPaths } from '@/utils/folders';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useBookStore } from '@/composables/useBookStore';
import { useShelfCapabilities } from '@/composables/useShelfCapabilities';
import { useFolderStore } from '@/composables/useFolderStore';
import { useTaskChainProgress } from '@/composables/useTaskChainProgress';
import { useToasts } from '@/composables/useToasts';
import { useReaderLaunch } from '@/composables/useReaderLaunch';
import { bookshelfWriter, getBookshelfProvider } from '@/providers';
import { ServerUnreachableError } from '@/providers/serverUnreachableError';
import type { BookTransferMode } from '@/api/books';
import { ApiError, InterruptedDownloadError } from '@/api/client';
import { bookPackageLink, sourceDownloadLink } from '@/api/sources';
import type { Book } from '@/types/book';
import { isArchiveFormat, isReadableFormat, type DownloadedFile } from '@/types/source';
import type { TaskStatus } from '@/types/task';
import { connectionErrorKey } from '@/utils/connectionError';
import { getFolderPath, folderPathEquals } from '@/utils/folders';
import { t } from '@/i18n';

interface UseBookActionsOptions {
  onDeleted?: (book: Book) => void;
  onMoved?: (book: Book, targetFolder: string) => void;
  onCopied?: (copy: Book, targetFolder: string) => void;
  onTransferred?: (book: Book, mode: BookTransferMode, status: TaskStatus) => void;
}

function clickDownload(href: string, name: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

interface DownloadRequest {
  saveOnPlatform?: () => Promise<string | void>;
  link: () => Promise<string | null>;
  fetchFile: () => Promise<DownloadedFile>;
}

function sourceRequest(bookId: string, sourceId: string): DownloadRequest {
  const { saveSourceToFile } = getPlatformCapabilities();
  return {
    saveOnPlatform: saveSourceToFile && (() => saveSourceToFile(bookId, sourceId)),
    link: () => sourceDownloadLink(bookId, sourceId),
    fetchFile: () => getBookshelfProvider().downloadSource(bookId, sourceId)
  };
}

function packageRequest(bookId: string): DownloadRequest {
  const { saveBookPackageToFile } = getPlatformCapabilities();
  return {
    saveOnPlatform: saveBookPackageToFile && (() => saveBookPackageToFile(bookId)),
    link: () => bookPackageLink(bookId),
    fetchFile: () => getBookshelfProvider().downloadBookPackage(bookId)
  };
}

async function saveInBrowser(request: DownloadRequest): Promise<void> {
  const direct = getPlatformCapabilities().downloadsByLink ? await request.link() : null;
  if (direct) {
    clickDownload(direct, '');
    return;
  }
  const { blob, name } = await request.fetchFile();
  const url = URL.createObjectURL(blob);
  clickDownload(url, name);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function readableSourceId(book: Book): Promise<string> {
  const sources = await getBookshelfProvider().listSources(book.id);
  if (sources.length === 0 && book.current_source) return book.current_source;
  const current = sources.find((source) => source.id === book.current_source);
  const chosen = current
    ?? sources.filter((source) => isReadableFormat(source.format)).at(-1)
    ?? sources.filter((source) => !isArchiveFormat(source.format)).at(-1)
    ?? sources.at(-1);
  if (!chosen) throw new Error(t('bookDetail.errors.downloadFailed'));
  return chosen.id;
}

function downloadErrorMessage(err: unknown): string {
  if (err instanceof ServerUnreachableError) return t('bookDetail.errors.exportNeedsServer');
  if (err instanceof InterruptedDownloadError) return t('bookDetail.errors.downloadInterrupted');
  const key = err instanceof ApiError ? connectionErrorKey(err) : null;
  if (key) return t(key);
  return err instanceof Error ? err.message : t('bookDetail.errors.downloadFailed');
}

export function useBookActions(options: UseBookActionsOptions = {}) {
  const router = useRouter();
  const { folders, folderMeta: metadata, loaded: foldersLoaded, fetchFolders } = useFolderStore();
  const { fetchBooks } = useBookStore();
  const { showToast } = useToasts();
  const { launchReader } = useReaderLaunch();
  const { localFolder } = useShelfCapabilities();

  const downloading = ref(false);
  const actionError = ref('');
  const deleteTarget = ref<Book | null>(null);
  const deleting = ref(false);
  const moveTarget = ref<Book | null>(null);
  const moving = ref(false);
  const copyTarget = ref<Book | null>(null);
  const copying = ref(false);
  const transferTarget = ref<Book | null>(null);
  const transferMode = ref<BookTransferMode>('copy');

  const {
    status: transferStatus,
    percentage: transferPercentage,
    error: transferError,
    started: transferStarted,
    running: transferring,
    finished: transferFinished,
    start: beginTransfer,
    reset: resetTransfer
  } = useTaskChainProgress({
    onSettled: (status) => {
      if (status === 'failed') {
        return;
      }
      const target = transferTarget.value;
      void fetchBooks();
      if (target) {
        options.onTransferred?.(target, transferMode.value, status);
      }
    },
    startFailedMessage: () => t('bookDetail.errors.transferFailed'),
    pollFailedMessage: () => t('bookDetail.errors.transferPollFailed')
  });

  const moveFolderOptions = computed(() => {
    const currentFolder = moveTarget.value ? getFolderPath(moveTarget.value) : '';
    return sortFolderPaths([...new Set(folders.value.filter((folder) => folder && folder !== '/'))]
      .filter((folder) => !folderPathEquals(folder, currentFolder)).sort(), metadata?.value ?? {});
  });

  const copyFolderOptions = computed(() =>
    sortFolderPaths([...new Set(folders.value.filter((folder) => folder && folder !== '/'))].sort(), metadata?.value ?? {})
  );

  const canOpenBookFolder = computed(() => localFolder.value && Boolean(getPlatformCapabilities().openBookFolder));

  function goRead(id: string, sectionIndex?: number): void {
    launchReader(id, sectionIndex);
  }

  function openDetail(id: string): void {
    void router.push(`/books/${id}`);
  }

  async function openBookFolder(id: string): Promise<void> {
    try {
      await getPlatformCapabilities().openBookFolder?.(id);
      actionError.value = '';
    } catch (err) {
      actionError.value = err instanceof Error ? err.message : t('bookDetail.errors.openFolderFailed');
    }
  }

  async function runDownload(resolveRequest: () => DownloadRequest | Promise<DownloadRequest>): Promise<void> {
    if (downloading.value) {
      return;
    }

    downloading.value = true;
    actionError.value = '';

    try {
      const request = await resolveRequest();
      if (request.saveOnPlatform) {
        const location = await request.saveOnPlatform();
        if (typeof location === 'string' && location) {
          showToast(t('bookDetail.messages.exported', { location }));
        }
      } else {
        await saveInBrowser(request);
      }
    } catch (err) {
      actionError.value = downloadErrorMessage(err);
    } finally {
      downloading.value = false;
    }
  }

  function downloadBook(book: Book): Promise<void> {
    return runDownload(async () => sourceRequest(book.id, await readableSourceId(book)));
  }

  function downloadSource(bookId: string, sourceId: string): Promise<void> {
    return runDownload(() => sourceRequest(bookId, sourceId));
  }

  function downloadBookPackage(bookId: string): Promise<void> {
    return runDownload(() => packageRequest(bookId));
  }

  function requestMove(book: Book): void {
    moveTarget.value = book;
    actionError.value = '';
    if (!foldersLoaded.value) {
      void fetchFolders();
    }
  }

  function cancelMove(): void {
    if (!moving.value) {
      moveTarget.value = null;
    }
  }

  async function submitMove(targetFolder: string): Promise<void> {
    const target = moveTarget.value;
    if (!target || moving.value) {
      return;
    }

    if (folderPathEquals(getFolderPath(target), targetFolder)) {
      moveTarget.value = null;
      return;
    }

    moving.value = true;
    actionError.value = '';

    try {
      await bookshelfWriter().updateBookFolder(target.id, targetFolder);
      moveTarget.value = null;
      void fetchBooks();
      options.onMoved?.(target, targetFolder);
    } catch (err) {
      actionError.value = err instanceof Error ? err.message : t('bookDetail.errors.moveFailed');
    } finally {
      moving.value = false;
    }
  }

  function requestCopy(book: Book): void {
    copyTarget.value = book;
    actionError.value = '';
    if (!foldersLoaded.value) {
      void fetchFolders();
    }
  }

  function cancelCopy(): void {
    if (!copying.value) {
      copyTarget.value = null;
    }
  }

  async function submitCopy(targetFolder: string): Promise<void> {
    const target = copyTarget.value;
    if (!target || copying.value) {
      return;
    }

    copying.value = true;
    actionError.value = '';

    try {
      const copy = await bookshelfWriter().copyBook(target.id, targetFolder);
      copyTarget.value = null;
      void fetchBooks();
      options.onCopied?.(copy, targetFolder);
    } catch (err) {
      actionError.value = err instanceof Error ? err.message : t('bookDetail.errors.copyFailed');
    } finally {
      copying.value = false;
    }
  }

  function requestTransfer(book: Book): void {
    transferTarget.value = book;
    actionError.value = '';
    resetTransfer();
  }

  function cancelTransfer(): void {
    if (transferring.value) {
      return;
    }
    transferTarget.value = null;
    resetTransfer();
  }

  async function submitTransfer(payload: {
    targetShelfId: string;
    targetFolder: string;
    mode: BookTransferMode;
  }): Promise<void> {
    const target = transferTarget.value;
    if (!target || transferStarted.value) {
      return;
    }

    transferMode.value = payload.mode;
    await beginTransfer(() =>
      bookshelfWriter().transferBook(target.id, payload.targetShelfId, payload.targetFolder, payload.mode)
    );
  }

  function requestDelete(book: Book): void {
    deleteTarget.value = book;
  }

  function cancelDelete(): void {
    deleteTarget.value = null;
  }

  async function confirmDelete(): Promise<void> {
    const target = deleteTarget.value;
    if (!target || deleting.value) {
      return;
    }

    deleting.value = true;
    actionError.value = '';

    try {
      await bookshelfWriter().deleteBook(target.id);
      deleting.value = false;
      deleteTarget.value = null;
      options.onDeleted?.(target);
    } catch (err) {
      deleting.value = false;
      actionError.value = err instanceof Error ? err.message : t('bookDetail.errors.deleteFailed');
    }
  }

  function dismissActionError(): void {
    actionError.value = '';
  }

  return {
    downloading,
    actionError,
    deleteTarget,
    deleting,
    moveTarget,
    moving,
    moveFolderOptions,
    copyTarget,
    copying,
    copyFolderOptions,
    transferTarget,
    transferMode,
    transferStatus,
    transferPercentage,
    transferError,
    transferStarted,
    transferring,
    transferFinished,
    requestTransfer,
    cancelTransfer,
    submitTransfer,
    canOpenBookFolder,
    goRead,
    openDetail,
    openBookFolder,
    downloadBook,
    downloadSource,
    downloadBookPackage,
    requestMove,
    cancelMove,
    submitMove,
    requestCopy,
    cancelCopy,
    submitCopy,
    requestDelete,
    cancelDelete,
    confirmDelete,
    dismissActionError
  };
}
