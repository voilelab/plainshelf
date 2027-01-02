import type { PdfOutlineEntry } from '@/utils/pdfDocument';

export function lastOutlineEntryAt(entries: PdfOutlineEntry[], page: number): number {
  let found = -1;
  let foundPage = -1;
  entries.forEach((entry, index) => {
    if (entry.page === null || entry.page > page || entry.page < foundPage) return;
    found = index;
    foundPage = entry.page;
  });
  return found;
}
