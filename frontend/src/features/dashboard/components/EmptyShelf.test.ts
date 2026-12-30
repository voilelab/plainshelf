// @vitest-environment jsdom
import { defineComponent, h } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  writesEnabled: null as { value: boolean } | null,
  selectedShelfID: null as { value: string } | null,
  provider: {} as Record<string, unknown>
}));

vi.mock('@/composables/useWriteAccess', async () => {
  const { ref } = await import('vue');
  state.writesEnabled = ref(true);
  return { useWriteAccess: () => ({ writesEnabled: state.writesEnabled }) };
});

vi.mock('@/composables/useShelvesStore', async () => {
  const { ref } = await import('vue');
  state.selectedShelfID = ref('');
  return { useShelvesStore: () => ({ selectedShelfID: state.selectedShelfID }) };
});

vi.mock('@/providers', () => ({ getBookshelfProvider: () => state.provider }));

import EmptyShelf from './EmptyShelf.vue';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';

const RouterLinkStub = defineComponent({
  props: { to: { type: [String, Object], default: '' } },
  setup(props, { slots }) {
    return () =>
      h('a', { class: 'router-link-stub', 'data-to': JSON.stringify(props.to) }, slots.default?.());
  }
});

function mountShelf() {
  return mount(EmptyShelf, { components: { RouterLink: RouterLinkStub } });
}

beforeEach(() => {
  setLocale('en');
  state.writesEnabled!.value = true;
  state.selectedShelfID!.value = '';
  state.provider = {};
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('EmptyShelf', () => {
  it('offers the import action when the shelf is writable', () => {
    state.writesEnabled!.value = true;
    const { host } = mountShelf();

    const importLink = host.querySelector('.empty-shelf-import');
    expect(importLink).not.toBeNull();
    expect(importLink?.getAttribute('data-to')).toContain('import');
    expect(host.querySelector('.empty-shelf-description')?.textContent).toContain(
      'Import your first book'
    );
  });

  it('hides the import action and reads as read-only when writes are unavailable', () => {
    state.writesEnabled!.value = false;
    const { host } = mountShelf();

    expect(host.querySelector('.empty-shelf-import')).toBeNull();
    expect(host.querySelector('.empty-shelf-docs')).not.toBeNull();
    expect(host.querySelector('.empty-shelf-description')?.textContent).toContain(
      'no books yet'
    );
  });

  it('marks the getting started guide as English in the zh-Hant interface', () => {
    setLocale('zh-Hant');
    const { host } = mountShelf();

    expect(host.querySelector('.empty-shelf-docs')?.textContent).toContain('英文');
  });

  it('shows the active shelf folder path on the desktop and reveals it on click', async () => {
    const openDesktopShelfFolder = vi.fn(() => Promise.resolve());
    state.selectedShelfID!.value = 'my-books';
    state.provider = {
      getDesktopShelfDetails: vi.fn(() =>
        Promise.resolve({ id: 'my-books', name: 'My Books', path: '/home/reader/shelf', scan_interval: '' })
      ),
      openDesktopShelfFolder
    };
    const { host } = mountShelf();

    await vi.waitFor(() =>
      expect(host.querySelector('.empty-shelf-path-value')?.textContent).toContain('/home/reader/shelf')
    );
    expect(host.querySelector('.empty-shelf-path-label')?.textContent).toContain('Shelf folder');

    host.querySelector<HTMLButtonElement>('.empty-shelf-path-value')?.click();
    expect(openDesktopShelfFolder).toHaveBeenCalledWith('my-books');
  });

  it('shows the path as plain text where the folder cannot be revealed', async () => {
    state.selectedShelfID!.value = 'novels';
    state.provider = {
      getDesktopShelfDetails: vi.fn(() => Promise.resolve({ id: 'novels', name: 'Novels', path: 'this browser’s storage' }))
    };
    const { host } = mountShelf();

    await vi.waitFor(() =>
      expect(host.querySelector('.empty-shelf-path-text')?.textContent).toBe('this browser’s storage')
    );
    expect(host.querySelector('.empty-shelf-path button')).toBeNull();
  });

  it('omits the folder path off the desktop', async () => {
    state.selectedShelfID!.value = 'my-books';
    state.provider = {};
    const { host } = mountShelf();

    await Promise.resolve();
    expect(host.querySelector('.empty-shelf-path')).toBeNull();
  });
});

vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => ({ shelves: { getShelfDetails: state.provider.getDesktopShelfDetails }, openShelfFolder: state.provider.openDesktopShelfFolder }) }));
