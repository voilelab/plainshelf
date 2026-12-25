import { ApiError } from '@/api/client';

const SOURCE_UNREACHABLE_CODES = new Set(['SOURCE_UNAVAILABLE', 'BOOK_NOT_DOWNLOADED']);

export function isServerUnreachableError(err: unknown): boolean {
  if (!(err instanceof ApiError)) {
    return true;
  }
  return err.isTimeout || SOURCE_UNREACHABLE_CODES.has(err.code ?? '');
}
