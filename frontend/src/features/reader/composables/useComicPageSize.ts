import { preferenceRef } from '@/composables/preferenceRef';
import {
  clampComicZoom,
  COMIC_ZOOM_DEFAULT,
  COMIC_ZOOM_STEP,
  parseComicFit,
  type ComicFit
} from '@/features/reader/utils/comicPageSize';

const FIT_KEY = 'reader-comic-fit';
const ZOOM_KEY = 'reader-comic-zoom';

function parseZoom(raw: string | null): number {
  return raw === null ? COMIC_ZOOM_DEFAULT : clampComicZoom(Number(raw));
}

export function useComicPageSize() {
  const fitPreference = preferenceRef<ComicFit>(FIT_KEY, { parse: parseComicFit, serialize: (value) => value });
  const zoomPreference = preferenceRef(ZOOM_KEY, { parse: parseZoom, serialize: String });
  const fit = fitPreference.value;
  const zoom = zoomPreference.value;

  function setFit(value: string): void {
    fitPreference.set(parseComicFit(value));
  }
  function setZoom(value: number): void {
    zoomPreference.set(clampComicZoom(value));
  }

  return {
    fit,
    zoom,
    setFit,
    zoomIn: () => setZoom(zoom.value + COMIC_ZOOM_STEP),
    zoomOut: () => setZoom(zoom.value - COMIC_ZOOM_STEP),
    resetZoom: () => setZoom(COMIC_ZOOM_DEFAULT)
  };
}
