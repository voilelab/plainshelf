import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { t } from '@/i18n';

export type { PDFDocumentProxy };

function openFailureMessage(err: unknown): string {
  return err instanceof Error && err.name === 'PasswordException'
    ? t('reader.pdf.passwordProtected')
    : t('reader.pdf.unreadable');
}

export async function openPdfDocument(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  const { loadPdf } = await import('@/utils/pdfjsRuntime');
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

export interface PdfOutlineEntry {
  title: string;
  depth: number;
  page: number | null;
}

type PdfOutlineNode = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>[number];

async function outlinePage(doc: PDFDocumentProxy, dest: PdfOutlineNode['dest']): Promise<number | null> {
  try {
    const target: unknown = (typeof dest === 'string' ? await doc.getDestination(dest) : dest)?.[0];
    const page = typeof target === 'number'
      ? target
      : target ? await doc.getPageIndex(target as Parameters<PDFDocumentProxy['getPageIndex']>[0]) : -1;
    return Number.isInteger(page) && page >= 0 && page < doc.numPages ? page : null;
  } catch {
    return null;
  }
}

export async function readPdfOutline(doc: PDFDocumentProxy): Promise<PdfOutlineEntry[]> {
  const flatten = (nodes: PdfOutlineNode[], depth: number): { node: PdfOutlineNode; depth: number }[] =>
    nodes.flatMap((node) => [{ node, depth }, ...flatten(node.items ?? [], depth + 1)]);
  const nodes = flatten(await doc.getOutline() ?? [], 0);
  return Promise.all(nodes.map(async ({ node, depth }) => ({
    title: node.title.trim(),
    depth,
    page: await outlinePage(doc, node.dest)
  })));
}
