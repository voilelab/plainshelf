import { withMovedShelf } from '@/storage/deviceDocument';

export const READING_PROGRESS_DOCUMENT_VERSION = 2;

export interface ProgressEntry {
  offset: number;
  at: number;
}

export interface ReadingProgressDocument {
  version: number;
  shelves: Record<string, Record<string, ProgressEntry>>;
}

export function createReadingProgressDocument(): ReadingProgressDocument {
  return { version: READING_PROGRESS_DOCUMENT_VERSION, shelves: {} };
}

function normalizeCount(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    return null;
  }
  return value;
}

export function parseProgressEntry(value: unknown): ProgressEntry | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const offset = normalizeCount(record.offset);
  if (offset === null) {
    return null;
  }
  const at = normalizeCount(record.at) ?? 0;
  if (offset === 0 && at === 0) {
    return null;
  }
  return { offset, at };
}

function normalizeShelf(value: unknown): Record<string, ProgressEntry> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }

  const books: Record<string, ProgressEntry> = {};
  for (const [bookID, entryValue] of Object.entries(value as Record<string, unknown>)) {
    const trimmedID = bookID.trim();
    const entry = parseProgressEntry(entryValue);
    if (trimmedID && entry !== null) {
      books[trimmedID] = entry;
    }
  }
  return books;
}

export function parseReadingProgressDocument(
  text: string | null | undefined
): ReadingProgressDocument {
  if (typeof text !== 'string' || text.trim() === '') {
    return createReadingProgressDocument();
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return createReadingProgressDocument();
  }

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return createReadingProgressDocument();
  }

  const candidate = raw as Partial<ReadingProgressDocument>;
  if (candidate.version !== READING_PROGRESS_DOCUMENT_VERSION) {
    return createReadingProgressDocument();
  }

  const shelves: Record<string, Record<string, ProgressEntry>> = {};
  if (
    typeof candidate.shelves === 'object' &&
    candidate.shelves !== null &&
    !Array.isArray(candidate.shelves)
  ) {
    for (const [shelfKey, value] of Object.entries(candidate.shelves)) {
      const trimmedKey = shelfKey.trim();
      const books = normalizeShelf(value);
      if (trimmedKey && Object.keys(books).length > 0) {
        shelves[trimmedKey] = books;
      }
    }
  }

  return { version: READING_PROGRESS_DOCUMENT_VERSION, shelves };
}

export function serializeReadingProgressDocument(doc: ReadingProgressDocument): string {
  return JSON.stringify(doc);
}

export function getBookReadingOffset(
  doc: ReadingProgressDocument,
  shelfKey: string,
  bookID: string
): number {
  return doc.shelves[shelfKey]?.[bookID]?.offset ?? 0;
}

export function getBookReadingEntry(
  doc: ReadingProgressDocument,
  shelfKey: string,
  bookID: string
): ProgressEntry | null {
  return doc.shelves[shelfKey]?.[bookID] ?? null;
}

export function getShelfReadingEntries(
  doc: ReadingProgressDocument,
  shelfKey: string
): Record<string, ProgressEntry> {
  return { ...(doc.shelves[shelfKey] ?? {}) };
}

function setBookEntry(
  doc: ReadingProgressDocument,
  shelfKey: string,
  bookID: string,
  entry: ProgressEntry
): ReadingProgressDocument {
  return {
    ...doc,
    shelves: {
      ...doc.shelves,
      [shelfKey]: { ...(doc.shelves[shelfKey] ?? {}), [bookID]: entry }
    }
  };
}

export function withBookReadingOffset(
  doc: ReadingProgressDocument,
  shelfKey: string,
  bookID: string,
  offset: number,
  at: number = Date.now()
): ReadingProgressDocument {
  const trimmedShelfKey = shelfKey.trim();
  const trimmedBookID = bookID.trim();
  if (!trimmedShelfKey || !trimmedBookID) {
    return doc;
  }

  const previous = doc.shelves[trimmedShelfKey]?.[trimmedBookID];
  const normalizedOffset = normalizeCount(offset);

  if (normalizedOffset === null || normalizedOffset === 0) {
    if (!previous || previous.offset === 0) {
      return doc;
    }
    return setBookEntry(doc, trimmedShelfKey, trimmedBookID, { offset: 0, at });
  }

  if (previous && previous.offset === normalizedOffset) {
    return doc;
  }

  return setBookEntry(doc, trimmedShelfKey, trimmedBookID, { offset: normalizedOffset, at });
}

function keepLaterEntries(
  added: Record<string, ProgressEntry>,
  existing: Record<string, ProgressEntry>
): Record<string, ProgressEntry> {
  const books = { ...existing };
  for (const [bookID, entry] of Object.entries(added)) {
    if (!books[bookID] || entry.at > books[bookID].at) {
      books[bookID] = entry;
    }
  }
  return books;
}

export function withMovedReadingProgress(
  doc: ReadingProgressDocument,
  fromKey: string,
  toKey: string
): ReadingProgressDocument {
  return withMovedShelf(doc, fromKey, toKey, keepLaterEntries);
}

export function withMergedReadingProgress(
  doc: ReadingProgressDocument,
  shelfKey: string,
  entries: Record<string, ProgressEntry>
): ReadingProgressDocument {
  return {
    ...doc,
    shelves: { ...doc.shelves, [shelfKey]: keepLaterEntries(entries, doc.shelves[shelfKey] ?? {}) }
  };
}
