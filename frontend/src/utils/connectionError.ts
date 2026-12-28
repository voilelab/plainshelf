import { ApiError, NetworkError } from '@/api/client';
import { BookNotDownloadedError, ServerUnreachableError } from '@/providers/serverUnreachableError';

const CODE_KEYS: Record<string, string> = {
  SOURCE_UNAVAILABLE: 'downloads.detail.sourceUnavailable',
  BOOK_NOT_DOWNLOADED: 'downloads.detail.notDownloaded',
  SOURCE_UNAUTHORIZED: 'downloads.detail.sourceUnauthorized',
  NOT_A_SHELF: 'shelfSource.notAShelf'
};

export function connectionErrorKey(err: unknown): string | null {
  if (err instanceof BookNotDownloadedError) {
    return CODE_KEYS.BOOK_NOT_DOWNLOADED;
  }
  if (err instanceof ServerUnreachableError || err instanceof NetworkError) {
    return CODE_KEYS.SOURCE_UNAVAILABLE;
  }
  if (err instanceof ApiError) {
    return err.isTimeout ? CODE_KEYS.SOURCE_UNAVAILABLE : (CODE_KEYS[err.code ?? ''] ?? null);
  }
  return null;
}
