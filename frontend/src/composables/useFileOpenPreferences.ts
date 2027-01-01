import { preferenceRef } from './preferenceRef';

export type FileOpenMode = 'built-in' | 'default-app';

function openModeRef(key: string, fallback: FileOpenMode) {
  return preferenceRef<FileOpenMode>(key, {
    parse: (raw) => (raw === 'built-in' || raw === 'default-app' ? raw : fallback),
    serialize: (mode) => mode
  });
}

const pdfMode = openModeRef('pdf-open-mode', 'built-in');
const epubMode = openModeRef('epub-open-mode', 'default-app');

export function usePdfOpenPreference() {
  return { pdfOpenMode: pdfMode.value, setPdfOpenMode: pdfMode.set };
}

export function useEpubOpenPreference() {
  return { epubOpenMode: epubMode.value, setEpubOpenMode: epubMode.set };
}
