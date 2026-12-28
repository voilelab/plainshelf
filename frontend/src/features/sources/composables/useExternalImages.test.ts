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
const C = 'https://c.test/c.png';
const content = `one ![a](${A})\n\n![b](${B})\n\n![a again](${A})\n`;
const png = new Blob(['png'], { type: 'image/png' });

function openedDialog(text = content) {
  const applied = vi.fn();
  const scope = effectScope();
  const dialog = scope.run(() => useExternalImages(applied));
  if (!dialog) throw new Error('no dialog');
  dialog.open({ bookId: 'book', sourceId: 'src', content: text });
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

  it('names the first chapter and counts the places of a failure', async () => {
    const { dialog } = openedDialog(`## One\n\n![b](${B})\n\n## Two\n\n![b](${B})\n`);
    await dialog.download();
    expect(dialog.failures.value).toMatchObject([{ chapter: 'One', places: 2 }]);
  });

  it('applies at once when every image was downloaded', async () => {
    mocks.fetchExternalImage.mockResolvedValue(png);
    const { dialog, applied } = await downloadedDialog();
    expect(mocks.putSourceAsset).toHaveBeenCalledTimes(2);
    expect(dialog.step.value).toBe('closed');
    expect(applied).toHaveBeenCalledOnce();
  });

  it('shows the error when applying at once fails', async () => {
    mocks.fetchExternalImage.mockResolvedValue(png);
    mocks.putSourceAsset.mockRejectedValue(new Error('full'));
    const { dialog } = await downloadedDialog();
    expect(dialog.step.value).toBe('result');
    expect(dialog.applyError.value).toBe('apply');
  });

  it('deletes the chosen images and stores the downloaded ones', async () => {
    const { dialog } = await downloadedDialog();
    dialog.chooseDeletion(B, true);
    await dialog.apply();
    const name = mocks.putSourceAsset.mock.calls[0][2] as string;
    expect(mocks.updateSourceContent).toHaveBeenCalledWith(
      'book', 'src', `one\n![a](assets/${name})\n\n![a again](assets/${name})\n`
    );
  });

  it('deletes images when nothing was downloaded', async () => {
    mocks.fetchExternalImage.mockRejectedValue(new Error('offline'));
    const { dialog } = await downloadedDialog();
    await dialog.apply();
    expect(mocks.updateSourceContent).not.toHaveBeenCalled();

    dialog.chooseDeletionForAll(true);
    await dialog.apply();
    expect(mocks.putSourceAsset).not.toHaveBeenCalled();
    expect(mocks.updateSourceContent).toHaveBeenCalledWith('book', 'src', 'one\n');
  });

  it('retries only the failures and keeps the choices', async () => {
    mocks.fetchExternalImage.mockImplementation(async (_book: string, _source: string, url: string) => {
      if (url === C) return png;
      throw new Error('offline');
    });
    const { dialog } = openedDialog(`${content}\n![c](${C})\n`);
    await dialog.download();
    dialog.chooseDeletionForAll(true);

    mocks.fetchExternalImage.mockClear();
    mocks.fetchExternalImage.mockImplementation(async (_book: string, _source: string, url: string) => {
      if (url === B) throw new ApiError('gone', { status: 422, code: 'EXTERNAL_IMAGE_NOT_FOUND' });
      return png;
    });
    await dialog.retry();

    expect(mocks.fetchExternalImage.mock.calls.map((call) => call[2])).toEqual([A, B]);
    expect(dialog.downloadedCount.value).toBe(2);
    expect(dialog.failures.value).toMatchObject([{ url: B, code: 'EXTERNAL_IMAGE_NOT_FOUND' }]);
    expect([...dialog.deletions.value]).toEqual([B]);
  });

  it('returns to the choices when a retry is cancelled', async () => {
    const { dialog } = await downloadedDialog();
    dialog.chooseDeletion(B, true);
    let finish: (blob: Blob) => void = () => undefined;
    mocks.fetchExternalImage.mockImplementation(() => new Promise<Blob>((resolve) => { finish = resolve; }));
    const running = dialog.retry();
    dialog.close();
    finish(png);
    await running;

    expect(dialog.step.value).toBe('result');
    expect(dialog.downloadedCount.value).toBe(1);
    expect([...dialog.deletions.value]).toEqual([B]);
  });
});
