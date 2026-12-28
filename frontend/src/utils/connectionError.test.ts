import { expect, it } from 'vitest';
import { ApiError, NetworkError } from '@/api/client';
import { BookNotDownloadedError, ServerUnreachableError } from '@/providers/serverUnreachableError';
import { connectionErrorKey } from './connectionError';

it.each([
  [new NetworkError(new TypeError('Failed to fetch')), 'downloads.detail.sourceUnavailable'],
  [new ServerUnreachableError(), 'downloads.detail.sourceUnavailable'],
  [new ApiError('timed out', { isTimeout: true }), 'downloads.detail.sourceUnavailable'],
  [new BookNotDownloadedError(), 'downloads.detail.notDownloaded'],
  [new ApiError('raw', { status: 503, code: 'BOOK_NOT_DOWNLOADED' }), 'downloads.detail.notDownloaded'],
  [new ApiError('raw', { status: 503, code: 'NOT_A_SHELF' }), 'shelfSource.notAShelf'],
  [new ApiError('book not found', { status: 404 }), null],
  [new TypeError('x is undefined'), null]
])('maps %s to %s', (err, key) => {
  expect(connectionErrorKey(err)).toBe(key);
});
