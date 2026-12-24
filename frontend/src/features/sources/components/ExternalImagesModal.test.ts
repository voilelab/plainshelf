// @vitest-environment jsdom
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '@/i18n';
import { mount } from '../../../../testing/mount';
import ExternalImagesModal from './ExternalImagesModal.vue';

const base = {
  step: 'result',
  imageCount: 2,
  sites: [{ host: 'a.test', count: 2 }],
  processed: 2,
  currentHost: '',
  downloadedCount: 0,
  failures: [] as Array<{ url: string; alt: string; code: string }>,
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

  it('gives a reason for each failure and offers no empty apply', async () => {
    const text = await dialogText({
      failures: [
        { url: 'https://a.test/1.png', alt: 'Map', code: 'EXTERNAL_IMAGE_NOT_FOUND' },
        { url: 'https://a.test/2.png', alt: '', code: 'SOMETHING_NEW' }
      ]
    });
    expect(text).toContain('Map');
    expect(text).toContain('The image no longer exists (404)');
    expect(text).toContain('The download failed');
    expect(buttons()).toEqual(['Close']);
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
});
