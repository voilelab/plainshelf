// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, h, type App } from 'vue';
import EpubImportPanel from './EpubImportPanel.vue';
import { setLocale } from '@/i18n';

let app: App | null = null;

function mount(preset: 'markdown' | 'plain' | 'images'): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  app = createApp({
    setup: () => () =>
      h(EpubImportPanel, { preset, includeDescription: true, error: '', disabled: false, saving: false })
  });
  app.mount(host);
  return host;
}

beforeEach(() => setLocale('en'));

afterEach(() => {
  app?.unmount();
  app = null;
  document.body.innerHTML = '';
});

describe('EpubImportPanel', () => {
  it('shows comic pages as a saved EPUB default', () => {
    const host = mount('images');
    expect(host.querySelector('[data-format="epub"]')?.textContent).toContain('Comic pages (images)');
  });
});
