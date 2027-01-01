// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import CoverPanel from './CoverPanel.vue';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';

beforeEach(() => {
  setLocale('en');
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('CoverPanel', () => {
  it('emits the next value as a boolean rather than a DOM event', () => {
    const onChange = vi.fn();
    const { host } = mount(CoverPanel, { props: { value: false, disabled: false, onChange } });

    host.querySelector<HTMLElement>('[role="switch"]')?.click();

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
