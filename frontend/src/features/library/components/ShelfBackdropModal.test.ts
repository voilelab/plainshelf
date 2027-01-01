// @vitest-environment jsdom
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';
import { useShelvesStore } from '@/composables/useShelvesStore';
import ShelfBackdropModal from './ShelfBackdropModal.vue';

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function radio(label: string): HTMLButtonElement {
  const found = document.body.querySelector<HTMLButtonElement>(`[role="radio"][aria-label="${label}"]`);
  if (!found) throw new Error(`no radio labelled ${label}`);
  return found;
}

async function open(): Promise<void> {
  mount(ShelfBackdropModal, { props: { open: true } });
  await nextTick();
  await settle();
}

beforeEach(() => {
  setLocale('en');
  useShelvesStore().selectedShelfID.value = `shelf-${Math.random()}`;
  URL.createObjectURL = vi.fn(() => 'blob:backdrop');
  URL.revokeObjectURL = vi.fn();
});

describe('ShelfBackdropModal', () => {
  it('offers placement only once a background is picked, and strength only for the pages', async () => {
    await open();
    const placements = document.body.querySelector<HTMLFieldSetElement>('fieldset')!;
    const slider = document.body.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect(placements.disabled).toBe(true);
    expect(slider.disabled).toBe(true);

    radio('Sky').click();
    await settle();
    expect(placements.disabled).toBe(false);
    expect(slider.disabled).toBe(true);

    placements.querySelector<HTMLInputElement>('input[value="content"]')!.click();
    await settle();
    expect(slider.disabled).toBe(false);

    slider.value = '40';
    slider.dispatchEvent(new Event('input'));
    slider.dispatchEvent(new Event('change'));
    await settle();
    expect(document.body.querySelector('output')?.textContent).toBe('40%');
  });
});
