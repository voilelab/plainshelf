// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick, reactive } from 'vue';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { mount } from '#testing/mount';
import PdfPageCanvas from './PdfPageCanvas.vue';

function fakeDocument(render = vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() }))) {
  const getPage = vi.fn(async () => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: 200 * scale, height: 300 * scale }),
    render
  }));
  return { doc: { getPage } as unknown as PDFDocumentProxy, getPage, render };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
  await nextTick();
}

afterEach(() => vi.unstubAllGlobals());

describe('PdfPageCanvas', () => {
  it('fits the page to the viewport and draws it at the device pixel ratio', async () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { doc, getPage, render } = fakeDocument();
    const onReady = vi.fn();
    const { host } = mount(PdfPageCanvas, { props: () => ({
      document: doc, page: { name: '3', missing: false }, index: 2,
      viewport: { width: 400, height: 300 }, fit: 'fit-height', zoom: 100, onReady
    }) });
    await settle();

    expect(getPage).toHaveBeenCalledWith(3);
    const canvas = host.querySelector('canvas')!;
    expect(canvas.style.width).toBe('200px');
    expect(canvas.style.height).toBe('300px');
    expect(canvas.width).toBe(400);
    expect(canvas.height).toBe(600);
    expect(canvas.getAttribute('aria-label')).toBe('Page 3');
    expect(render).toHaveBeenCalledOnce();
    expect(onReady).toHaveBeenCalledOnce();
  });

  it('redraws when the zoom changes and cancels the draw it replaces', async () => {
    const cancel = vi.fn();
    const render = vi.fn(() => ({ promise: new Promise<void>(() => {}), cancel }));
    const { doc } = fakeDocument(render);
    const props = reactive({ zoom: 100 });
    mount(PdfPageCanvas, { props: () => ({
      document: doc, page: { name: '1', missing: false }, index: 0,
      viewport: { width: 400, height: 300 }, fit: 'fit-height', zoom: props.zoom
    }) });
    await settle();
    props.zoom = 200;
    await settle();

    expect(render).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('keeps a huge page within the canvas pixel budget', async () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const { doc } = fakeDocument();
    const { host } = mount(PdfPageCanvas, { props: () => ({
      document: doc, page: { name: '1', missing: false }, index: 0,
      viewport: { width: 4000, height: 6000 }, fit: 'fit-height', zoom: 300
    }) });
    await settle();
    const canvas = host.querySelector('canvas')!;
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(16_000_000);
  });

  it('marks an undrawable page unavailable and still reports it ready', async () => {
    const render = vi.fn(() => ({ promise: Promise.reject(new Error('bad page')), cancel: vi.fn() }));
    const { doc } = fakeDocument(render);
    const onReady = vi.fn();
    const { host } = mount(PdfPageCanvas, { props: () => ({
      document: doc, page: { name: '1', missing: false }, index: 0,
      viewport: { width: 400, height: 300 }, fit: 'fit-height', zoom: 100, onReady
    }) });
    await settle();

    expect(host.textContent).toContain('Page 1 is unavailable');
    expect(onReady).toHaveBeenCalledOnce();
  });
});
