/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { COMIC_ZOOM_MAX, COMIC_ZOOM_MIN } from '@/features/reader/utils/comicPageSize';
import { useComicPageSize } from './useComicPageSize';

describe('useComicPageSize', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('fits the height at 100% when nothing is stored', () => {
    const { fit, zoom } = useComicPageSize();
    expect(fit.value).toBe('fit-height');
    expect(zoom.value).toBe(100);
  });

  it('starts from the stored fit and zoom', () => {
    window.localStorage.setItem('reader-comic-fit', 'fit-width');
    window.localStorage.setItem('reader-comic-zoom', '150');
    const { fit, zoom } = useComicPageSize();
    expect(fit.value).toBe('fit-width');
    expect(zoom.value).toBe(150);
  });

  it('stores a chosen fit and falls back to fit-height on an unknown one', () => {
    const { fit, setFit } = useComicPageSize();
    setFit('original');
    expect(window.localStorage.getItem('reader-comic-fit')).toBe('original');
    setFit('stretch');
    expect(fit.value).toBe('fit-height');
    expect(window.localStorage.getItem('reader-comic-fit')).toBe('fit-height');
  });

  it('steps the zoom by 25 and resets it to 100', () => {
    const { zoom, zoomIn, zoomOut, resetZoom } = useComicPageSize();
    zoomIn();
    expect(zoom.value).toBe(125);
    expect(window.localStorage.getItem('reader-comic-zoom')).toBe('125');
    zoomOut();
    zoomOut();
    expect(zoom.value).toBe(75);
    resetZoom();
    expect(window.localStorage.getItem('reader-comic-zoom')).toBe('100');
  });

  it('stores the zoom clamped at both bounds', () => {
    window.localStorage.setItem('reader-comic-zoom', String(COMIC_ZOOM_MAX));
    const { zoom, zoomIn, zoomOut } = useComicPageSize();
    zoomIn();
    expect(zoom.value).toBe(COMIC_ZOOM_MAX);
    expect(window.localStorage.getItem('reader-comic-zoom')).toBe(String(COMIC_ZOOM_MAX));

    window.localStorage.setItem('reader-comic-zoom', String(COMIC_ZOOM_MIN));
    const low = useComicPageSize();
    low.zoomOut();
    expect(low.zoom.value).toBe(COMIC_ZOOM_MIN);
    expect(window.localStorage.getItem('reader-comic-zoom')).toBe(String(COMIC_ZOOM_MIN));
  });

  it('keeps two readers in step when one changes the zoom', () => {
    const first = useComicPageSize();
    const second = useComicPageSize();
    first.zoomIn();
    expect(second.zoom.value).toBe(125);
  });
});
