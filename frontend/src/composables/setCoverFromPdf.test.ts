// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSourceContent: vi.fn(),
  getSourceAsset: vi.fn(),
  uploadBookCoverBlob: vi.fn(),
  openPdfDocument: vi.fn(),
  renderPdfPage: vi.fn()
}));
vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({ getSourceContent: mocks.getSourceContent, getSourceAsset: mocks.getSourceAsset }),
  bookshelfWriter: () => ({ uploadBookCoverBlob: mocks.uploadBookCoverBlob })
}));
vi.mock('@/utils/pdfDocument', () => ({
  openPdfDocument: mocks.openPdfDocument,
  renderPdfPage: mocks.renderPdfPage
}));

import { setCoverFromPdfSource } from './setCoverFromPdf';

const image = new Blob(['jpeg'], { type: 'image/jpeg' });
const destroy = vi.fn();
const getPage = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSourceContent.mockResolvedValue('field-notes.pdf\n');
  mocks.getSourceAsset.mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(8) });
  mocks.renderPdfPage.mockReturnValue({ promise: Promise.resolve() });
  mocks.openPdfDocument.mockResolvedValue({ getPage, loadingTask: { destroy } });
  getPage.mockResolvedValue({ getViewport: () => ({ width: 400, height: 800 }) });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(image));
});

afterEach(() => vi.restoreAllMocks());

describe('setCoverFromPdfSource', () => {
  it('uploads the first page with its long edge at 1600 pixels', async () => {
    await setCoverFromPdfSource('paper', 'original');

    expect(mocks.getSourceAsset).toHaveBeenCalledWith('paper', 'original', 'field-notes.pdf');
    expect(getPage).toHaveBeenCalledWith(1);
    expect(mocks.renderPdfPage).toHaveBeenCalledWith(
      expect.anything(), expect.any(HTMLCanvasElement), { width: 400, height: 800 }, 2
    );
    expect(mocks.uploadBookCoverBlob).toHaveBeenCalledWith('paper', image);
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('releases the document and uploads nothing when the page cannot be drawn', async () => {
    mocks.renderPdfPage.mockReturnValue({ promise: Promise.reject(new Error('bad page')) });

    await expect(setCoverFromPdfSource('paper', 'original')).rejects.toThrow('bad page');
    expect(mocks.uploadBookCoverBlob).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('refuses a source that names no file', async () => {
    mocks.getSourceContent.mockResolvedValue('\n');
    await expect(setCoverFromPdfSource('paper', 'original')).rejects.toThrow();
    expect(mocks.openPdfDocument).not.toHaveBeenCalled();
  });
});
