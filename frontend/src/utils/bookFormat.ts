import type { BookFormat } from '@/types/book';
import { isSourceFormat } from '@/types/source';

export function resolveReadingFormat(
  sourceFormat: string | undefined,
  bookFormat: string | undefined
): BookFormat {
  if (isSourceFormat(sourceFormat)) {
    return sourceFormat;
  }

  return isSourceFormat(bookFormat) ? bookFormat : 'txt';
}
