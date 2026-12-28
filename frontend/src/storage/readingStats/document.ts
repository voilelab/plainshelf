import { withMovedShelf } from '@/storage/deviceDocument';

export const READING_STATS_DOCUMENT_VERSION = 1;

export const READING_STATS_RETENTION_DAYS = 400;

export const MAX_SECONDS_PER_CALL = 120;
export const MAX_SECONDS_PER_DAY = 24 * 60 * 60;

export interface ReadingStatsDocument {
  version: number;
  shelves: Record<string, Record<string, number>>;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function createReadingStatsDocument(): ReadingStatsDocument {
  return { version: READING_STATS_DOCUMENT_VERSION, shelves: {} };
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(value, hi));
}

function isValidDateKey(value: string): boolean {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return toIsoDate(parsed) === value;
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeSeconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return clamp(Math.round(value), 0, MAX_SECONDS_PER_DAY);
}

function normalizeDays(value: unknown): Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }

  const days: Record<string, number> = {};
  for (const [date, seconds] of Object.entries(value as Record<string, unknown>)) {
    if (!isValidDateKey(date)) {
      continue;
    }
    const normalized = normalizeSeconds(seconds);
    if (normalized > 0) {
      days[date] = normalized;
    }
  }
  return days;
}

export function parseReadingStatsDocument(text: string | null | undefined): ReadingStatsDocument {
  if (typeof text !== 'string' || text.trim() === '') {
    return createReadingStatsDocument();
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return createReadingStatsDocument();
  }

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return createReadingStatsDocument();
  }

  const candidate = raw as Partial<ReadingStatsDocument>;
  if (candidate.version !== READING_STATS_DOCUMENT_VERSION) {
    return createReadingStatsDocument();
  }

  const shelves: Record<string, Record<string, number>> = {};
  if (
    typeof candidate.shelves === 'object' &&
    candidate.shelves !== null &&
    !Array.isArray(candidate.shelves)
  ) {
    for (const [key, value] of Object.entries(candidate.shelves)) {
      const days = normalizeDays(value);
      if (Object.keys(days).length > 0) {
        shelves[key] = days;
      }
    }
  }

  return { version: READING_STATS_DOCUMENT_VERSION, shelves };
}

export function serializeReadingStatsDocument(doc: ReadingStatsDocument): string {
  return JSON.stringify(doc);
}

export function getReadingStatsRange(
  doc: ReadingStatsDocument,
  key: string,
  from: string,
  to: string
): Record<string, number> {
  const days = doc.shelves[key];
  if (!days || from > to) {
    return {};
  }

  const result: Record<string, number> = {};
  for (const [date, seconds] of Object.entries(days)) {
    if (date >= from && date <= to && seconds > 0) {
      result[date] = seconds;
    }
  }
  return result;
}

export function withReadingSeconds(
  doc: ReadingStatsDocument,
  key: string,
  date: string,
  seconds: number,
  now: Date = new Date()
): ReadingStatsDocument {
  const added = clamp(Math.round(seconds), 0, MAX_SECONDS_PER_CALL);
  const today = toIsoDate(now);
  if (added <= 0 || !key || !isValidDateKey(date) || date > today) {
    return doc;
  }

  const oldest = new Date(now);
  oldest.setHours(0, 0, 0, 0);
  oldest.setDate(oldest.getDate() - (READING_STATS_RETENTION_DAYS - 1));
  const oldestKey = toIsoDate(oldest);
  if (date < oldestKey) {
    return doc;
  }

  const previous = doc.shelves[key] ?? {};
  const days: Record<string, number> = {};
  for (const [existing, value] of Object.entries(previous)) {
    if (existing >= oldestKey && existing <= today) {
      days[existing] = value;
    }
  }
  days[date] = clamp((days[date] ?? 0) + added, 0, MAX_SECONDS_PER_DAY);

  return { ...doc, shelves: { ...doc.shelves, [key]: days } };
}

export function withMovedReadingStats(
  doc: ReadingStatsDocument,
  fromKey: string,
  toKey: string
): ReadingStatsDocument {
  return withMovedShelf(doc, fromKey, toKey, (moved, existing) => {
    const days = { ...existing };
    for (const [date, seconds] of Object.entries(moved)) {
      days[date] = clamp((days[date] ?? 0) + seconds, 0, MAX_SECONDS_PER_DAY);
    }
    return days;
  });
}
