import { preferenceRef } from './preferenceRef';

export type PdfOpenMode = 'built-in' | 'default-app';

const openMode = preferenceRef<PdfOpenMode>('pdf-open-mode', {
  parse: (raw) => (raw === 'default-app' ? 'default-app' : 'built-in'),
  serialize: (mode) => mode
});

export function usePdfOpenPreference() {
  return { pdfOpenMode: openMode.value, setPdfOpenMode: openMode.set };
}
