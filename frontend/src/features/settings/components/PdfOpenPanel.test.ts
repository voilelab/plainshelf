// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';

const mocks = vi.hoisted(() => ({ platform: {} as Record<string, unknown> }));

vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => mocks.platform }));

import { setLocale } from '@/i18n';
import PdfOpenPanel from './PdfOpenPanel.vue';

beforeEach(() => setLocale('en'));

it.each([
  ['a copy', true, 'read-only copy of it'],
  ['the shelf file', false, 'opens the PDF in your shelf']
])('explains that %s is opened', (_what, externalOpenUsesCopy, text) => {
  mocks.platform = { openSourceExternally: vi.fn(), externalOpenUsesCopy };
  const { host } = mount(PdfOpenPanel);
  expect(host.querySelector('.setting-description')?.textContent).toContain(text);
});
