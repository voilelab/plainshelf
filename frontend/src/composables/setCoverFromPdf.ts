import { t } from '@/i18n';
import { bookshelfWriter, getBookshelfProvider } from '@/providers';
import { originalFileName } from '@/types/source';
import { openPdfDocument, renderPdfPage, type PDFDocumentProxy } from '@/utils/pdfDocument';

const COVER_LONG_EDGE = 1600;
const JPEG_QUALITY = 0.92;

async function pdfPageImage(doc: PDFDocumentProxy, index: number): Promise<Blob> {
  const page = await doc.getPage(index + 1);
  const { width, height } = page.getViewport({ scale: 1 });
  const canvas = document.createElement('canvas');
  await renderPdfPage(page, canvas, { width, height }, COVER_LONG_EDGE / Math.max(width, height)).promise;
  const image = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
  });
  if (!image) throw new Error(t('bookDetail.cover.generator.exportFailed'));
  return image;
}

export async function setCoverFromPdfPage(bookId: string, doc: PDFDocumentProxy, index: number): Promise<void> {
  await bookshelfWriter().uploadBookCoverBlob(bookId, await pdfPageImage(doc, index));
}

export async function setCoverFromPdfSource(bookId: string, sourceId: string): Promise<void> {
  const provider = getBookshelfProvider();
  const name = originalFileName(await provider.getSourceContent(bookId, sourceId));
  if (!name) throw new Error(t('reader.pdf.unreadable'));
  const file = await provider.getSourceAsset(bookId, sourceId, name);
  const doc = await openPdfDocument(await file.arrayBuffer());
  try {
    await setCoverFromPdfPage(bookId, doc, 0);
  } finally {
    void doc.loadingTask.destroy();
  }
}
