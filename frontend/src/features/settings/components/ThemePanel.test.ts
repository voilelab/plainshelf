// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('reka-ui', async () => {
  const { defineComponent, h, inject, provide } = await import('vue');
  const passthrough = (tag: string) =>
    defineComponent({ setup: (_p, { slots }) => () => h(tag, {}, slots.default?.()) });

  return {
    SelectRoot: defineComponent({
      props: { modelValue: { type: String, default: '' } },
      emits: ['update:modelValue'],
      setup(_props, { slots, emit }) {
        provide('select', (value: unknown) => emit('update:modelValue', value));
        return () => h('div', {}, slots.default?.());
      }
    }),
    SelectItem: defineComponent({
      props: { value: { type: String, required: true } },
      setup(props, { slots }) {
        const select = inject<(value: unknown) => void>('select');
        return () => h('button', { 'data-value': props.value, onClick: () => select?.(props.value) }, slots.default?.());
      }
    }),
    SelectContent: passthrough('div'),
    SelectItemText: passthrough('span'),
    SelectPortal: passthrough('div'),
    SelectTrigger: passthrough('button'),
    SelectValue: passthrough('span'),
    SelectViewport: passthrough('div')
  };
});

import ThemePanel from './ThemePanel.vue';
import { mount } from '#testing/mount';
import { initAppPalette } from '@/composables/useAppPalette';
import { initAppTheme } from '@/composables/useAppTheme';

beforeEach(() => {
  window.localStorage.clear();
  initAppTheme();
  initAppPalette();
});

describe('ThemePanel', () => {
  it('chooses the palette and the theme independently', () => {
    const { host } = mount(ThemePanel);
    const root = document.documentElement;

    host.querySelector<HTMLButtonElement>('button[data-value="lavender"]')?.click();
    host.querySelector<HTMLButtonElement>('button[data-value="dark"]')?.click();

    expect(root.getAttribute('data-palette')).toBe('lavender');
    expect(root.getAttribute('data-theme')).toBe('dark');

    host.querySelector<HTMLButtonElement>('button[data-value="beige"]')?.click();

    expect(root.hasAttribute('data-palette')).toBe(false);
    expect(root.getAttribute('data-theme')).toBe('dark');
  });
});
