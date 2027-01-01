// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, reactive, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReaderFont, ReaderTheme } from '@/features/reader/composables/useReaderSettings';
import { setReadingMode, usePageTurnPreference } from '@/composables/usePageTurnPreference';

vi.mock('@/components/BaseDialog.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'BaseDialogStub',
      props: { open: Boolean, title: String },
      setup(props, { slots }) {
        return () => (props.open ? h('div', { class: 'base-dialog-stub' }, slots.default?.()) : null);
      }
    })
  };
});

const shelf = vi.hoisted(() => ({ current: { value: null as { kind: 'color'; swatch: 'sage' } | null } }));

vi.mock('@/composables/useShelfBackdrop', async () => {
  const { ref } = await import('vue');
  shelf.current = ref(null);
  return { useShelfBackdrop: () => ({ current: shelf.current }) };
});

import { useReaderTypography } from '@/features/reader/composables/useReaderTypography';
import FontSelectionModal from './FontSelectionModal.vue';

interface Mounted {
  app: App;
  host: HTMLElement;
  props: { open: boolean; fontFamily: ReaderFont; theme: ReaderTheme };
  selected: ReaderFont[];
  selectedThemes: ReaderTheme[];
}

const mounted: Mounted[] = [];

function mountModal(
  fontFamily: ReaderFont = 'system',
  theme: ReaderTheme = 'light',
  offerMarginBackdrop = true
): Mounted {
  const host = document.createElement('div');
  document.body.append(host);
  const props = reactive({ open: true, fontFamily, theme });
  const selected: ReaderFont[] = [];
  const selectedThemes: ReaderTheme[] = [];

  const app = createApp(defineComponent({
    setup: () => () => h(FontSelectionModal, {
      open: props.open,
      fontFamily: props.fontFamily,
      theme: props.theme,
      offerMarginBackdrop,
      onClose: () => {},
      onSelect: (font: ReaderFont) => selected.push(font),
      onSelectTheme: (value: ReaderTheme) => selectedThemes.push(value)
    })
  }));
  app.mount(host);

  const entry = { app, host, props, selected, selectedThemes };
  mounted.push(entry);
  return entry;
}

function radios(host: HTMLElement): HTMLElement[] {
  return [...host.querySelectorAll<HTMLElement>('.font-selection-list [role="radio"]')];
}

function themeRadios(host: HTMLElement): HTMLElement[] {
  return [...host.querySelectorAll<HTMLElement>('.reader-theme-list [role="radio"]')];
}

function typographyRadios(host: HTMLElement): Record<string, HTMLElement[]> {
  return Object.fromEntries(
    [...host.querySelectorAll<HTMLElement>('.reader-typography-options')].map((group) => [
      host.querySelector(`#${group.getAttribute('aria-labelledby')}`)?.textContent ?? '',
      [...group.querySelectorAll<HTMLElement>('[role="radio"]')]
    ])
  );
}

afterEach(() => {
  while (mounted.length > 0) {
    mounted.pop()?.app.unmount();
  }
  document.body.innerHTML = '';
  useReaderTypography().resetTypography();
});

describe('FontSelectionModal', () => {
  it('emits the picked font when a radio is clicked', async () => {
    const { host, selected } = mountModal('system');
    await nextTick();

    radios(host)[2].click();
    await nextTick();

    expect(selected).toEqual(['noto-sans-tc']);
  });

  it('emits the picked theme without picking a font', async () => {
    const { host, selected, selectedThemes } = mountModal('noto-serif-tc', 'light');
    await nextTick();

    themeRadios(host)[2].click();
    await nextTick();

    expect(selectedThemes).toEqual(['dark']);
    expect(selected).toEqual([]);
  });

  it('switches text books between scrolling and turning pages', async () => {
    setReadingMode('scroll');
    const { host } = mountModal();
    await nextTick();

    const toggle = host.querySelector<HTMLElement>('[role="switch"][aria-labelledby^="paged-label"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    toggle.click();
    await nextTick();
    expect(usePageTurnPreference().readingMode.value).toBe('pages');

    toggle.click();
    await nextTick();
    expect(usePageTurnPreference().readingMode.value).toBe('scroll');
  });

  it('applies a layout choice to the sample and resets all of them at once', async () => {
    const { host } = mountModal();
    await nextTick();
    const sample = host.querySelector<HTMLElement>('.reader-typography-sample')!;
    const reset = host.querySelector<HTMLButtonElement>('.reader-typography-reset')!;
    expect(reset.disabled).toBe(true);

    const groups = typographyRadios(host);
    groups['Line spacing'][2].click();
    groups['First-line indent'][1].click();
    await nextTick();
    expect(sample.style.getPropertyValue('--reader-line-height')).toBe('2.2');
    expect(sample.style.getPropertyValue('--reader-first-line-indent')).toBe('2em');
    expect(reset.disabled).toBe(false);

    reset.click();
    await nextTick();
    expect(sample.style.getPropertyValue('--reader-line-height')).toBe('1.9');
    expect(sample.style.getPropertyValue('--reader-first-line-indent')).toBe('0');
    expect(reset.disabled).toBe(true);
  });
});
