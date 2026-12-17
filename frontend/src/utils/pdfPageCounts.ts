import { getPreference, setPreference } from '@/storage/preferences';

const PDF_PAGE_COUNTS_KEY = 'plainshelf.pdf.pageCounts';
const MAX_REMEMBERED = 500;

type PageCounts = Record<string, number>;

function countKey(bookId: string, sourceId: string): string {
  return `${bookId}/${sourceId}`;
}

function readCounts(): PageCounts {
  try {
    const parsed: unknown = JSON.parse(getPreference(PDF_PAGE_COUNTS_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed as PageCounts : {};
  } catch {
    return {};
  }
}

export function rememberedPdfPageCount(bookId: string, sourceId: string): number | null {
  const count = readCounts()[countKey(bookId, sourceId)];
  return Number.isInteger(count) && count > 0 ? count : null;
}

export function rememberPdfPageCount(bookId: string, sourceId: string, count: number): void {
  const key = countKey(bookId, sourceId);
  const counts = readCounts();
  delete counts[key];
  counts[key] = count;
  const entries = Object.entries(counts).slice(-MAX_REMEMBERED);
  setPreference(PDF_PAGE_COUNTS_KEY, JSON.stringify(Object.fromEntries(entries)));
}
