import { useShelfCapabilities } from './useShelfCapabilities';
import { computed, ref } from 'vue';
import { getBookshelfProvider } from '@/providers';
import type { DownloadState } from '@/types/book';
import { t } from '@/i18n';
import { ApiError } from '@/api/client';

const DOWNLOAD_ERROR_KEYS: Record<string, string> = {
  SOURCE_UNAVAILABLE: 'downloads.detail.sourceUnavailable',
  BOOK_NOT_DOWNLOADED: 'downloads.detail.sourceUnavailable',
  SOURCE_UNAUTHORIZED: 'downloads.detail.sourceUnauthorized'
};

function downloadErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const key = err.isTimeout ? DOWNLOAD_ERROR_KEYS.SOURCE_UNAVAILABLE : DOWNLOAD_ERROR_KEYS[err.code ?? ''];
    if (key) {
      return t(key);
    }
  }
  return err instanceof Error ? err.message : t('downloads.detail.downloadFailed');
}

export function useOfflineDownload(bookId: () => string) {
  const capability = useShelfCapabilities();
  const state = ref<DownloadState>('not_downloaded');
  const error = ref('');

  const supported = computed(() => {
    const provider = getBookshelfProvider();
    return capability.download.value && Boolean(provider.downloadBook && provider.removeDownload && provider.getDownloadState);
  });

  async function refresh(): Promise<void> {
    const provider = getBookshelfProvider();
    if (!supported.value || !provider.getDownloadState) {
      state.value = 'not_downloaded';
      return;
    }

    try {
      state.value = await provider.getDownloadState(bookId());
    } catch {
      state.value = 'not_downloaded';
    }
  }

  async function download(): Promise<void> {
    const provider = getBookshelfProvider();
    if (!supported.value || !provider.downloadBook) {
      return;
    }

    state.value = 'downloading';
    error.value = '';

    try {
      await provider.downloadBook(bookId());
      state.value = 'downloaded';
    } catch (err) {
      state.value = 'failed';
      error.value = downloadErrorMessage(err);
    }
  }

  async function remove(): Promise<void> {
    const provider = getBookshelfProvider();
    if (!supported.value || !provider.removeDownload) {
      return;
    }

    error.value = '';

    try {
      await provider.removeDownload(bookId());
      state.value = 'not_downloaded';
    } catch (err) {
      error.value = err instanceof Error ? err.message : t('downloads.removeConfirm.failed');
    }
  }

  return {
    state,
    error,
    supported,
    refresh,
    download,
    remove
  };
}
