import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { ApiError } from '@/api/client';

const mocks = vi.hoisted(() => ({
  fetchExternalImage: vi.fn(),
  getSourceContent: vi.fn(),
  putSourceAsset: vi.fn(),
  deleteSourceAsset: vi.fn(),
  updateSourceContent: vi.fn()
}));

vi.mock('@/providers', () => ({
  getBookshelfProvider: () => mocks,
  bookshelfWriter: () => mocks
}));

import { useExternalImages } from './useExternalImages';

const A = 'https://a.test/a.png';
const B = 'https://b.test/b.jpg';
const content = `one ![a](${A})\n\n![b](${B})\n\n![a again](${A})\n`;
const png = new Blob(['png'], { type: 'image/png' });

function openedDialog() {
  const applied = vi.fn();
  const scope = effectScope();
  const dialog = scope.run(() => useExternalImages(applied));
  if (!dialog) throw new Error('no dialog');
  dialog.open({ bookId: 'book', sourceId: 'src', content });
  return { dialog, applied, scope };
}

async function downloadedDialog() {
  const opened = openedDialog();
  await opened.dialog.download();
  return opened;
}

describe('useExternalImages', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getSourceContent.mockResolvedValue(content);
    mocks.deleteSourceAsset.mockResolvedValue(undefined);
    mocks.fetchExternalImage.mockImplementation(async (_book: string, _source: string, url: string) => {
      if (url === B) throw new ApiError('gone', { status: 422, code: 'EXTERNAL_IMAGE_NOT_FOUND' });
      return png;
    });
  });

  it('contacts no site before the user starts the download', () => {
    const { dialog } = openedDialog();
    expect(dialog.sites.value).toEqual([{ host: 'a.test', count: 1 }, { host: 'b.test', count: 1 }]);
    expect(mocks.fetchExternalImage).not.toHaveBeenCalled();
  });

  it('downloads each address once and writes nothing before applying', async () => {
    const { dialog } = await downloadedDialog();
    expect(mocks.fetchExternalImage.mock.calls.map((call) => call[2])).toEqual([A, B]);
    expect(dialog.step.value).toBe('result');
    expect(dialog.downloadedCount.value).toBe(1);
    expect(dialog.failures.value).toMatchObject([{ url: B, alt: 'b', code: 'EXTERNAL_IMAGE_NOT_FOUND' }]);

    dialog.close();
    expect(mocks.putSourceAsset).not.toHaveBeenCalled();
    expect(mocks.updateSourceContent).not.toHaveBeenCalled();
  });

  it('stores the downloaded images and keeps the failed link', async () => {
    const { dialog, applied } = await downloadedDialog();
    await dialog.apply();

    const name = mocks.putSourceAsset.mock.calls[0][2] as string;
    expect(name).toMatch(/^web-[0-9a-f]{16}\.png$/);
    expect(mocks.putSourceAsset.mock.calls).toEqual([['book', 'src', name, png]]);
    expect(mocks.updateSourceContent).toHaveBeenCalledWith(
      'book', 'src', `one\n![a](assets/${name})\n\n![b](${B})\n\n![a again](assets/${name})\n`
    );
    expect(dialog.step.value).toBe('closed');
    expect(applied).toHaveBeenCalledOnce();
  });

  it('stops at the current image when cancelled', async () => {
    let finish: (blob: Blob) => void = () => undefined;
    mocks.fetchExternalImage.mockImplementation(() => new Promise<Blob>((resolve) => { finish = resolve; }));
    const { dialog } = openedDialog();
    const running = dialog.download();
    const signal = mocks.fetchExternalImage.mock.calls[0][3] as AbortSignal;
    dialog.close();
    finish(png);
    await running;

    expect(signal.aborted).toBe(true);
    expect(mocks.fetchExternalImage).toHaveBeenCalledOnce();
    expect(dialog.step.value).toBe('closed');
  });

  it('stops the download when the page goes away', async () => {
    mocks.fetchExternalImage.mockImplementation(() => new Promise<Blob>(() => undefined));
    const { dialog, scope } = openedDialog();
    void dialog.download();
    scope.stop();
    expect((mocks.fetchExternalImage.mock.calls[0][3] as AbortSignal).aborted).toBe(true);
  });

  it('saves nothing when the source changed elsewhere', async () => {
    const { dialog } = await downloadedDialog();
    mocks.getSourceContent.mockResolvedValue(`${content}edited`);
    await dialog.apply();

    expect(dialog.applyError.value).toBe('changed');
    expect(mocks.putSourceAsset).not.toHaveBeenCalled();
    expect(mocks.updateSourceContent).not.toHaveBeenCalled();
  });

  it('removes stored images when the text is refused, and can retry', async () => {
    mocks.updateSourceContent.mockRejectedValueOnce(new Error('refused'));
    const { dialog, applied } = await downloadedDialog();
    await dialog.apply();

    expect(dialog.applyError.value).toBe('apply');
    expect(mocks.deleteSourceAsset).toHaveBeenCalledWith('book', 'src', mocks.putSourceAsset.mock.calls[0][2]);
    await dialog.apply();
    expect(applied).toHaveBeenCalledOnce();
  });

  it('keeps stored images when the text may have been saved', async () => {
    mocks.updateSourceContent.mockRejectedValue(new Error('connection lost'));
    const { dialog } = await downloadedDialog();
    mocks.getSourceContent.mockResolvedValueOnce(content).mockRejectedValue(new Error('offline'));
    await dialog.apply();

    expect(dialog.applyError.value).toBe('unconfirmed');
    expect(mocks.deleteSourceAsset).not.toHaveBeenCalled();
  });
});
