import type { Book, BookUpdateRequest } from '@/types/book';
import { normalizeLanguage } from '@/utils/language';
import { commaStringToList, listToCommaString } from '@/utils/metadata';

export type BookFormFields = Required<Omit<BookUpdateRequest, 'revision'>>;
export type BookFormField = keyof BookFormFields;

export function bookFormFields(book: Book): BookFormFields {
  return {
    title: book.title.trim(),
    authors: commaStringToList(listToCommaString(book.authors)),
    published_at: toFormDateValue(book.published_at),
    series: book.series ? { name: book.series.name.trim(), index: book.series.index } : null,
    nsfw: book.nsfw === true,
    star: normalizeStar(book.star),
    language: normalizeLanguage(book.language ?? ''),
    tags: commaStringToList(listToCommaString(book.tags)),
    comment: (book.comment ?? '').trim(),
    identifiers: trimIdentifierKeys(Object.entries(book.identifiers ?? {}))
  };
}

export function changedBookFields(before: BookFormFields, after: BookFormFields): BookFormField[] {
  return (Object.keys(after) as BookFormField[]).filter(
    (field) => comparable(before[field]) !== comparable(after[field])
  );
}

export function trimIdentifierKeys(entries: [string, string][]): Record<string, string> {
  return Object.fromEntries(
    entries.map(([key, value]) => [key.trim(), value] as const).filter(([key]) => key.length > 0)
  );
}

export function normalizeStar(rawValue: unknown): number {
  if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
    return 0;
  }
  return Math.min(5, Math.max(0, Math.trunc(rawValue)));
}

export function toFormDateValue(rawValue?: string): string {
  return rawValue?.slice(0, 10) ?? '';
}

function comparable(value: BookFormFields[BookFormField]): string {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return JSON.stringify(value);
  }
  return JSON.stringify(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}
