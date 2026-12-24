// @vitest-environment jsdom
import { h, nextTick, ref } from 'vue';
import { describe, expect, it } from 'vitest';

import SpoilerText from './SpoilerText.vue';
import { mount } from '#testing/mount';

describe('SpoilerText', () => {
  it('keeps the value out of the page until clicked, then covers a new value again', async () => {
    const value = ref('secret');
    const { host } = mount({
      render: () => h(SpoilerText, { value: value.value, revealLabel: 'Show token' })
    });
    const cover = host.querySelector('button')!;
    expect(cover.getAttribute('aria-label')).toBe('Show token');
    expect(host.innerHTML).not.toContain('secret');

    cover.click();
    await nextTick();
    expect(host.textContent).toBe('secret');
    expect(document.activeElement?.textContent).toBe('secret');

    value.value = 'replaced';
    await nextTick();
    expect(host.querySelector('button')).not.toBeNull();
    expect(host.innerHTML).not.toContain('replaced');
  });
});
