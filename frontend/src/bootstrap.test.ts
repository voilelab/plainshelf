// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./App.vue', () => ({ default: { render: () => 'regular app' } }));

async function bootAt(url: string): Promise<HTMLElement> {
  window.history.replaceState({}, '', url);
  document.body.innerHTML = '<div id="app"></div>';
  const { bootstrap } = await import('./bootstrap');
  await bootstrap();
  return document.getElementById('app')!;
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('?design-catalog=1', () => {
  it('shows every section in both themes without network or stored settings', async () => {
    localStorage.setItem('app-theme', 'dark');
    const stored = JSON.stringify(localStorage);

    const app = await bootAt('/?design-catalog=1');

    const panels = [...app.querySelectorAll<HTMLElement>('.catalog-panel')];
    expect(panels.map((panel) => panel.dataset.readerTheme)).toEqual(['light', 'dark']);
    for (const panel of panels) {
      const count = (selector: string) => panel.querySelectorAll(selector).length;
      expect(count('.base-switch')).toBe(4);
      expect(count('.base-switch[disabled]')).toBe(2);
      expect(count('.progress-bar')).toBeGreaterThan(0);
      expect(count('.pagination')).toBeGreaterThan(0);
      expect(count('.book-card-view')).toBeGreaterThan(0);
      expect(count('.book-list-row')).toBeGreaterThan(0);
      await vi.waitFor(() => expect(count('.reka-toast-danger')).toBe(1));
      expect(count('.reka-toast-info')).toBeGreaterThan(0);
    }
    expect(app.textContent).not.toContain('regular app');
    expect(JSON.stringify(localStorage)).toBe(stored);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('opens the dialog in the theme of the panel it came from', async () => {
    const app = await bootAt('/?design-catalog=1');
    const open = app.querySelector<HTMLElement>('[data-reader-theme="dark"] [data-catalog="dialog"] button')!;

    open.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    open.click();

    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it.each(['/', '/?design-catalog=0'])('boots the regular app at %s', async (url) => {
    const app = await bootAt(url);

    expect(app.textContent).toContain('regular app');
    expect(app.querySelector('.design-catalog')).toBeNull();
  });
});

describe('server error reference', () => {
  it('shows the incident of a failed API request', async () => {
    await bootAt('/');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 500, headers: { 'X-Request-Id': 'ABCD2345' } })));
    const { fetchJson } = await import('@/api/client');
    const { useErrorIncident } = await import('@/composables/useErrorIncident');

    await expect(fetchJson('/api/mode')).rejects.toThrow('boom');

    expect(useErrorIncident().incident.value).toBe('ABCD2345');
  });
});
