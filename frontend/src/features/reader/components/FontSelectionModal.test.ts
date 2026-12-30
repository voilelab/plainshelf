// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, reactive, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReaderFont, ReaderTheme } from '@/features/reader/composables/useReaderSettings';
import { setAnimatePageTurns, setReadingMode, usePageTurnPreference } from '@/composables/usePageTurnPreference';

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

// Reka UI 2.10.5 RovingFocusItem defers focus with nextTick; RadioGroupItem defers click with setTimeout.
async function settleKeyboardMove(): Promise<void> {
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

function arrow(target: HTMLElement, key: 'ArrowDown' | 'ArrowUp'): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

afterEach(() => {
  while (mounted.length > 0) {
    mounted.pop()?.app.unmount();
  }
  document.body.innerHTML = '';
  useReaderTypography().resetTypography();
});

describe('FontSelectionModal', () => {
  it('renders one Reka radio per font inside a single radiogroup', async () => {
    const { host } = mountModal();
    await nextTick();

    const groups = host.querySelectorAll('.font-selection-list[role="radiogroup"]');
    expect(groups).toHaveLength(1);
    expect(groups[0].getAttribute('aria-label')).toBe('Available reading fonts');
    expect(radios(host).map((radio) => radio.getAttribute('value'))).toEqual([
      'system',
      'noto-serif-tc',
      'noto-sans-tc'
    ]);
    expect(host.querySelectorAll('input[type="radio"]')).toHaveLength(0);
    expect(host.querySelectorAll('div[role="radiogroup"] > label')).toHaveLength(0);
  });

  it('drives the selected styling from data-state instead of a JS id comparison', async () => {
    const { host } = mountModal('noto-serif-tc');
    await nextTick();

    const states = radios(host).map((radio) => radio.dataset.state);
    expect(states).toEqual(['unchecked', 'checked', 'unchecked']);
    expect(radios(host).some((radio) => radio.classList.contains('active'))).toBe(false);

    const checkmarks = host.querySelectorAll('.font-selection-check');
    expect(checkmarks).toHaveLength(1);
    expect(checkmarks[0].textContent?.trim()).toBe('✓');
    expect(radios(host)[1].contains(checkmarks[0])).toBe(true);
  });

  it('keeps a single tab stop and hands entry focus to the checked font', async () => {
    const { host } = mountModal('noto-sans-tc');
    await nextTick();

    const group = host.querySelector<HTMLElement>('.font-selection-list[role="radiogroup"]')!;
    expect(group.tabIndex).toBe(0);
    expect(radios(host).map((radio) => radio.tabIndex)).toEqual([-1, -1, -1]);

    group.focus();
    group.dispatchEvent(new FocusEvent('focus', { bubbles: false }));
    await nextTick();

    expect(document.activeElement).toBe(radios(host)[2]);
    expect(radios(host).map((radio) => radio.tabIndex)).toEqual([-1, -1, 0]);
  });

  it('moves the selection with the arrow keys', async () => {
    const entry = mountModal('system');
    const { host, selected } = entry;
    await nextTick();

    radios(host)[0].focus();
    await settleKeyboardMove();
    expect(selected).toEqual([]);

    arrow(radios(host)[0], 'ArrowDown');
    await settleKeyboardMove();

    expect(document.activeElement).toBe(radios(host)[1]);
    expect(selected).toEqual(['noto-serif-tc']);

    entry.props.fontFamily = 'noto-serif-tc';
    await nextTick();

    arrow(radios(host)[1], 'ArrowUp');
    await settleKeyboardMove();

    expect(document.activeElement).toBe(radios(host)[0]);
    expect(selected).toEqual(['noto-serif-tc', 'system']);
  });

  it('emits the picked font when a radio is clicked', async () => {
    const { host, selected } = mountModal('system');
    await nextTick();

    radios(host)[2].click();
    await nextTick();

    expect(selected).toEqual(['noto-sans-tc']);
  });

  it('offers the three reader themes and marks the current one', async () => {
    const { host } = mountModal('system', 'sepia');
    await nextTick();

    expect(themeRadios(host).map((radio) => radio.getAttribute('value'))).toEqual(['light', 'sepia', 'dark']);
    expect(themeRadios(host).map((radio) => radio.dataset.state)).toEqual(['unchecked', 'checked', 'unchecked']);
    expect(host.querySelector('.font-selection-modal')?.getAttribute('data-reader-theme')).toBe('sepia');
  });

  it('emits the picked theme without picking a font', async () => {
    const { host, selected, selectedThemes } = mountModal('noto-serif-tc', 'light');
    await nextTick();

    themeRadios(host)[2].click();
    await nextTick();

    expect(selectedThemes).toEqual(['dark']);
    expect(selected).toEqual([]);
  });

  it('turns the page turn animation off and on for this device', async () => {
    setAnimatePageTurns(true);
    const { host } = mountModal();
    await nextTick();

    const toggle = host.querySelector<HTMLElement>('[role="switch"][aria-labelledby^="page-turn-label"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    toggle.click();
    await nextTick();
    expect(usePageTurnPreference().animatePageTurns.value).toBe(false);
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    toggle.click();
    await nextTick();
    expect(usePageTurnPreference().animatePageTurns.value).toBe(true);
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

  it('offers the shelf background beside the page once the shelf has one', async () => {
    shelf.current.value = null;
    const { host } = mountModal();
    await nextTick();
    const toggle = host.querySelector<HTMLButtonElement>('[role="switch"][aria-labelledby^="margin-backdrop"]')!;
    const hint = () => host.querySelector(`#${toggle.getAttribute('aria-describedby')}`)!.textContent;
    expect(toggle.disabled).toBe(true);
    expect(hint()).toContain('First choose a shelf background');

    shelf.current.value = { kind: 'color', swatch: 'sage' };
    await nextTick();
    expect(toggle.disabled).toBe(false);
    expect(hint()).toContain('wide enough');
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    toggle.click();
    await nextTick();
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    toggle.click();
  });

  it('leaves the shelf background out where the reader has no margins for it', async () => {
    const { host } = mountModal('system', 'light', false);
    await nextTick();

    expect(host.querySelector('[aria-labelledby^="margin-backdrop"]')).toBeNull();
  });

  it('offers fixed layout choices with the current look preselected', async () => {
    const { host } = mountModal();
    await nextTick();

    const groups = typographyRadios(host);
    expect(Object.fromEntries(
      Object.entries(groups).map(([label, options]) => [label, options.map((option) => option.textContent?.trim())])
    )).toEqual({
      'Line spacing': ['Compact', 'Standard', 'Relaxed'],
      'Paragraph spacing': ['None', 'Compact', 'Standard', 'Relaxed'],
      'First-line indent': ['None', '2 characters'],
      'Page margins': ['Narrow', 'Standard', 'Wide'],
      Alignment: ['Left', 'Justified']
    });
    const checked = Object.values(groups).map(
      (options) => options.find((option) => option.dataset.state === 'checked')?.textContent?.trim()
    );
    expect(checked).toEqual(['Standard', 'Standard', 'None', 'Standard', 'Left']);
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
