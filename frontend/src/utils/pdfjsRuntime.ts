import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerSrc from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

const cMapUrls = import.meta.glob<string>('/node_modules/pdfjs-dist/cmaps/*.bcmap', {
  query: '?url&no-inline',
  import: 'default',
  eager: true
});

class BundledBinaryDataFactory {
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const url = kind === 'cMapUrl' ? cMapUrls[`/node_modules/pdfjs-dist/cmaps/${filename}`] : undefined;
    if (!url) throw new Error(`No bundled ${kind} data for ${filename}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Unable to load ${url}`);
    return new Uint8Array(await response.arrayBuffer());
  }
}

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

const imageDecoderUrl = new URL(`${import.meta.env.BASE_URL}pdfjs-${pdfjs.version}/`, document.baseURI).href;

export function loadPdf(data: Uint8Array): pdfjs.PDFDocumentLoadingTask {
  return pdfjs.getDocument({
    data,
    cMapUrl: '/',
    cMapPacked: true,
    BinaryDataFactory: BundledBinaryDataFactory,
    useWasm: false,
    wasmUrl: imageDecoderUrl,
    enableXfa: false
  });
}
