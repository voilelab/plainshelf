import { ApiError } from '@/api/client';

const SOURCE_UNREACHABLE_CODES = new Set(['SOURCE_UNAVAILABLE', 'BOOK_NOT_DOWNLOADED']);

export class ServerUnreachableError extends Error {
  constructor(cause?: unknown) {
    super('The server is unreachable', { cause });
    this.name = 'ServerUnreachableError';
  }
}

export function isMissingResponseError(err: unknown): boolean {
  return !(err instanceof ApiError) || err.isTimeout;
}

export function isServerUnreachableError(err: unknown): boolean {
  if (isMissingResponseError(err)) {
    return true;
  }
  return err instanceof ApiError && SOURCE_UNREACHABLE_CODES.has(err.code ?? '');
}
