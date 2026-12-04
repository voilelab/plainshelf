import type { Book } from '@/types/book';

const COVER_WIDTH = 36;
const COVER_HEIGHT = 52;
export const DRAG_PREVIEW_OFFSET = 18;

export function createBookDragPreview(book: Book, count: number, source: Element | null, at: { x: number; y: number }): HTMLElement {
  const preview = document.createElement('div');
  preview.className = count > 1 ? 'book-drag-preview is-stack' : 'book-drag-preview';
  preview.style.left = `${at.x - DRAG_PREVIEW_OFFSET}px`;
  preview.style.top = `${at.y - DRAG_PREVIEW_OFFSET}px`;
  preview.append(coverThumb(source?.querySelector('img') ?? null));

  const text = document.createElement('span');
  text.className = 'book-drag-preview-text';
  text.append(span('book-drag-preview-title', book.title));
  const author = book.authors?.[0];
  if (author) text.append(span('book-drag-preview-meta', author));
  preview.append(text);

  if (count > 1) preview.append(span('book-drag-preview-count', String(count)));
  return preview;
}

function span(className: string, content: string): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = content;
  return el;
}

function coverThumb(img: HTMLImageElement | null): HTMLElement {
  if (!img?.complete || img.naturalWidth === 0) return span('book-drag-preview-cover is-empty', '');
  const scale = window.devicePixelRatio || 1;
  const canvas = document.createElement('canvas');
  canvas.className = 'book-drag-preview-cover';
  canvas.width = COVER_WIDTH * scale;
  canvas.height = COVER_HEIGHT * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return span('book-drag-preview-cover is-empty', '');
  const crop = coverCrop(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function coverCrop(width: number, height: number) {
  const target = COVER_WIDTH / COVER_HEIGHT;
  if (width / height > target) {
    const cropWidth = height * target;
    return { x: (width - cropWidth) / 2, y: 0, width: cropWidth, height };
  }
  const cropHeight = width / target;
  return { x: 0, y: (height - cropHeight) / 2, width, height: cropHeight };
}
