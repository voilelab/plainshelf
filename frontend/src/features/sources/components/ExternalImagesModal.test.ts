// @vitest-environment jsdom
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '@/i18n';
import { mount } from '../../../../testing/mount';
import ExternalImagesModal from './ExternalImagesModal.vue';

const lost = { url: 'https://a.test/1.png', alt: 'Map', chapter: 'Trip', places: 3, code: 'EXTERNAL_IMAGE_NOT_FOUND' };

const base = {
  step: 'result',
  imageCount: 2,
  sites: [{ host: 'a.test', count: 2 }],
  processed: 2,
  queued: 2,
  currentHost: '',
  downloadedCount: 0,
  failures: [] as Array<typeof lost>,
  deletions: new Set<string>(),
  applying: false,
  applyError: null as string | null
};

async function dialogText(props: Partial<typeof base>): Promise<string> {
  mount(ExternalImagesModal, { props: { ...base, ...props } });
  await nextTick();
  return document.body.querySelector('.external-images-modal')?.textContent ?? '';
}

function buttons(): string[] {
  return [...document.body.querySelectorAll('.external-images-actions button')].map((item) => item.textContent?.trim() ?? '');
}

beforeEach(() => setLocale('en'));

describe('ExternalImagesModal', () => {
  it('names the sites and the IP address before downloading', async () => {
    const text = await dialogText({ step: 'confirm' });
    expect(text).toContain('a.test');
    expect(text).toContain('they will see your IP address');
    expect(buttons()).toEqual(['Cancel', 'Download 2 images']);
  });

  it('gives the place and reason of each failure and applies nothing empty', async () => {
    const text = await dialogText({
      failures: [
        lost,
        { url: 'https://a.test/2.png', alt: '', chapter: 'Home', places: 1, code: 'SOMETHING_NEW' }
      ]
    });
    expect(text).toContain('Trip, used 3 times in this source');
    expect(text).toContain('Home');
    expect(text).toContain('The image no longer exists (404)');
    expect(text).toContain('The download failed');
    expect(buttons()).toEqual(['Close', 'Apply: store 0, delete 0']);
    expect(document.body.querySelector<HTMLButtonElement>('.external-images-actions .primary')?.disabled).toBe(true);
  });

  it('applies on request', async () => {
    const onApply = vi.fn();
    mount(ExternalImagesModal, { props: { ...base, downloadedCount: 1, onApply } });
    await nextTick();
    const apply = document.body.querySelector<HTMLButtonElement>('.external-images-actions .primary');
    apply?.click();
    expect(onApply).toHaveBeenCalledOnce();
  });

  it('blocks applying once the source is known to have changed', async () => {
    await dialogText({ downloadedCount: 1, applyError: 'changed' });
    expect(document.body.querySelector<HTMLButtonElement>('.external-images-actions .primary')?.disabled).toBe(true);
  });

  it('counts what applying stores and deletes', async () => {
    await dialogText({ downloadedCount: 2, failures: [lost], deletions: new Set([lost.url]) });
    expect(buttons().at(-1)).toBe('Apply: store 2, delete 1');
  });

  it('keeps every link by default and reports each choice', async () => {
    const onChoose = vi.fn();
    const onChooseAll = vi.fn();
    const onRetry = vi.fn();
    mount(ExternalImagesModal, { props: { ...base, failures: [lost], onChoose, onChooseAll, onRetry } });
    await nextTick();
    const [keep, remove] = document.body.querySelectorAll<HTMLInputElement>('.external-images-choice input');
    expect([keep.checked, remove.checked]).toEqual([true, false]);
    remove.click();
    expect(onChoose).toHaveBeenCalledWith(lost.url, true);

    const [keepAll, deleteAll, retry] = document.body.querySelectorAll<HTMLButtonElement>('.external-images-bulk button');
    deleteAll.click();
    keepAll.click();
    retry.click();
    expect(onChooseAll.mock.calls).toEqual([[true], [false]]);
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
