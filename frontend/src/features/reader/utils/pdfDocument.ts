import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { t } from '@/i18n';

export type { PDFDocumentProxy };

function openFailureMessage(err: unknown): string {
  return err instanceof Error && err.name === 'PasswordException'
    ? t('reader.pdf.passwordProtected')
    : t('reader.pdf.unreadable');
}

export async function openPdfDocument(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  const { loadPdf } = await import('@/features/reader/utils/pdfjsRuntime');
  const task = loadPdf(new Uint8Array(data));
  try {
    return await task.promise;
  } catch (err) {
    void task.destroy();
    throw new Error(openFailureMessage(err), { cause: err });
  }
}

export function renderPdfPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  cssSize: { width: number; height: number },
  pixelRatio: number
): RenderTask {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: (cssSize.width / base.width) * pixelRatio });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  return page.render({ canvas, viewport });
}
