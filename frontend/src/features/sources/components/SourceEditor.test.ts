// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, h, nextTick, ref, type App } from 'vue';
import SourceEditor from './SourceEditor.vue';
import { setLocale } from '@/i18n';

let app: App | null = null;
const findOpen = ref(false);

async function mount(): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement('div'));
  app = createApp({
    setup: () => () =>
      h(SourceEditor, {
        modelValue: 'one two one\n',
        sourceId: 'source-1',
        findBarId: 'find-bar',
        findOpen: findOpen.value,
        'onUpdate:findOpen': (open: boolean) => {
          findOpen.value = open;
        }
      })
  });
  app.mount(host);
  await nextTick();
  return host;
}

function findBar(host: HTMLElement): HTMLElement | null {
  return host.querySelector('[role="group"][aria-label="Find and replace"]');
}

function press(target: Element, key: string, init: KeyboardEventInit = {}): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
}

beforeEach(() => {
  setLocale('en');
  findOpen.value = false;
});

afterEach(() => {
  app?.unmount();
  app = null;
  document.body.innerHTML = '';
});

describe('SourceEditor find bar', () => {
  it('starts collapsed', async () => {
    const host = await mount();
    expect(findBar(host)).toBeNull();
  });

  it('opens on Ctrl+F from the editor and focuses the find field', async () => {
    const host = await mount();
    const content = host.querySelector('.cm-content');
    if (!content) throw new Error('editor content is missing');
    press(content, 'f', { ctrlKey: true });
    await nextTick();
    await nextTick();
    const bar = findBar(host);
    expect(bar).not.toBeNull();
    expect(document.activeElement).toBe(bar?.querySelector('input'));
  });

  it('opens on Meta+F', async () => {
    const host = await mount();
    press(host.querySelector('.editor-panel') as Element, 'f', { metaKey: true });
    await nextTick();
    expect(findBar(host)).not.toBeNull();
  });

  it('closes on Escape inside the bar', async () => {
    findOpen.value = true;
    const host = await mount();
    const input = findBar(host)?.querySelector('input');
    if (!input) throw new Error('find field is missing');
    press(input, 'Escape');
    await nextTick();
    expect(findBar(host)).toBeNull();
  });

  it('closes on Escape from the editor after a find moved focus there', async () => {
    findOpen.value = true;
    const host = await mount();
    const input = findBar(host)?.querySelector('input');
    if (!input) throw new Error('find field is missing');
    input.value = 'one';
    input.dispatchEvent(new Event('input'));
    await nextTick();
    press(input, 'Enter');
    await nextTick();
    const content = host.querySelector('.cm-content');
    expect(content?.contains(document.activeElement), 'a match moves focus into the editor').toBe(true);
    press(content as Element, 'Escape');
    await nextTick();
    expect(findBar(host)).toBeNull();
    expect(host.querySelectorAll('.cm-searchMatch')).toHaveLength(0);
  });

  it('shows no save status of its own', async () => {
    const host = await mount();
    expect(host.textContent).not.toContain('No pending changes');
    expect(host.textContent).not.toContain('Unsaved changes');
  });
});
