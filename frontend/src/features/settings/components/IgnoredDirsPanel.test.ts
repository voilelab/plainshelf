// @vitest-environment jsdom
import { nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getIgnoredDirs: vi.fn(),
  saveIgnoredDirs: vi.fn(),
  resetIgnoredDirs: vi.fn(),
  SHELF_CONFIG_CONFLICT: 'SHELF_CONFIG_CONFLICT'
}));
vi.mock('@/api/ignoredDirs', () => api);

const access = vi.hoisted(() => ({ writesEnabled: true }));
vi.mock('@/composables/useWriteAccess', async () => {
  const { ref: r } = await import('vue');
  return { useWriteAccess: () => ({ writesEnabled: r(access.writesEnabled) }) };
});

const stores = vi.hoisted(() => ({ fetchBooks: vi.fn(), fetchFolders: vi.fn() }));
vi.mock('@/composables/useBookStore', () => ({ useBookStore: () => ({ fetchBooks: stores.fetchBooks }) }));
vi.mock('@/composables/useFolderStore', () => ({ useFolderStore: () => ({ fetchFolders: stores.fetchFolders }) }));
const shelf = vi.hoisted(() => ({ id: null as null | { value: string } }));
vi.mock('@/composables/useShelvesStore', async () => {
  const { computed: c, ref: r } = await import('vue');
  const selectedShelfID = r('s1');
  shelf.id = selectedShelfID;
  return {
    useShelvesStore: () => ({
      selectedShelfID,
      selectedShelf: c(() => ({ id: selectedShelfID.value, name: 'NAS shelf' })),
      ensureShelvesLoaded: () => Promise.resolve()
    })
  };
});

const skipped = vi.hoisted(() => ({ getSkippedDirs: vi.fn() }));
vi.mock('@/api/skippedDirs', () => skipped);

import IgnoredDirsPanel from './IgnoredDirsPanel.vue';
import { ApiError } from '@/api/client';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';

const DEFAULTS = [
  { name: '@eaDir', reason: 'Synology index' },
  { name: '#recycle', reason: 'Synology bin' }
];

function state(overrides: Record<string, unknown> = {}) {
  return {
    fromShelfConfig: false,
    dirs: DEFAULTS.map((dir) => ({ ...dir })),
    defaults: DEFAULTS.map((dir) => ({ ...dir })),
    version: '',
    readOnly: false,
    ...overrides
  };
}

async function flush(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

async function mountPanel(initial = state()) {
  api.getIgnoredDirs.mockResolvedValueOnce(initial);
  const { host } = mount(IgnoredDirsPanel);
  await flush();
  return host;
}

function button(host: HTMLElement, testid: string): HTMLButtonElement | null {
  return host.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`);
}

function names(host: HTMLElement): HTMLInputElement[] {
  return [...host.querySelectorAll<HTMLInputElement>('[data-testid="ignored-dir-name"]')];
}

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

beforeEach(() => {
  if (shelf.id) shelf.id.value = 's1';
  setLocale('en');
  access.writesEnabled = true;
  vi.clearAllMocks();
});

describe('IgnoredDirsPanel', () => {
  it('says the list replaces the defaults rather than adding to them', async () => {
    const host = await mountPanel();

    expect(host.querySelector('[data-testid="ignored-dirs-replaces"]')?.textContent)
      .toContain('replaces the built-in defaults rather than adding to them');
    expect(host.textContent).toContain('This shelf uses the built-in defaults.');
    expect(names(host).map((input) => input.value)).toEqual(['@eaDir', '#recycle']);
  });

  it('warns, naming the consequence, when the list leaves out a default', async () => {
    const host = await mountPanel();
    expect(host.querySelector('[data-testid="ignored-dirs-missing-defaults"]')).toBeNull();

    button(host, 'ignored-dir-remove')?.click();
    await flush();

    const warning = host.querySelector('[data-testid="ignored-dirs-missing-defaults"]')?.textContent ?? '';
    expect(warning).toContain('@eaDir');
    expect(warning).not.toContain('#recycle');
    expect(warning).toContain('will be listed as folders');
    expect(warning).toContain('appear in the library');
  });

  it('reports every problem to the parent, and an empty list without one', async () => {
    const onNotices = vi.fn();
    api.getIgnoredDirs.mockResolvedValueOnce(state());
    const { host } = mount(IgnoredDirsPanel, { props: { onNotices } });
    await flush();
    expect(onNotices).toHaveBeenLastCalledWith([]);

    button(host, 'ignored-dir-remove')?.click();
    skipped.getSkippedDirs.mockResolvedValueOnce({
      available: true,
      scannedAt: 1,
      dirs: [{ folder: ['@Snapshot'], rule: 'default', reason: '', books: 3 }]
    });
    button(host, 'skipped-dirs-check')?.click();
    await flush();
    expect(onNotices).toHaveBeenLastCalledWith([
      expect.stringContaining('@eaDir'),
      expect.stringContaining('1 skipped directory holds books')
    ]);

    api.saveIgnoredDirs.mockResolvedValueOnce(state({ version: 'v2' }));
    button(host, 'ignored-dirs-save')?.click();
    await flush();
    expect(onNotices).toHaveBeenLastCalledWith([]);
  });

  it('reports a failed load to the parent', async () => {
    const onNotices = vi.fn();
    api.getIgnoredDirs.mockRejectedValueOnce(new Error('shelf unreachable'));
    mount(IgnoredDirsPanel, { props: { onNotices } });
    await flush();

    expect(onNotices).toHaveBeenLastCalledWith(['shelf unreachable']);
  });

  it('saves the edited list with the version it was read at, then reloads the library', async () => {
    const host = await mountPanel(state({ version: 'v1' }));

    button(host, 'ignored-dir-add')?.click();
    await flush();
    type(names(host)[2], '  @Snapshot ');
    await flush();
    api.saveIgnoredDirs.mockResolvedValueOnce(state({ fromShelfConfig: true, version: 'v2' }));
    button(host, 'ignored-dirs-save')?.click();
    await flush();

    expect(api.saveIgnoredDirs).toHaveBeenCalledWith(
      [...DEFAULTS, { name: '@Snapshot', reason: '' }], 'v1', 's1'
    );
    expect(stores.fetchBooks).toHaveBeenCalled();
    expect(stores.fetchFolders).toHaveBeenCalled();
    expect(host.textContent).toContain('Saved.');
  });

  it('keeps Save off while a row has no name', async () => {
    const host = await mountPanel();

    button(host, 'ignored-dir-add')?.click();
    await flush();

    expect(button(host, 'ignored-dirs-save')?.disabled).toBe(true);
    expect(host.textContent).toContain('Every row needs a directory name.');
  });

  it('resets by removing the field, not by writing the default names', async () => {
    const own = state({ fromShelfConfig: true, dirs: [{ name: '@Snapshot', reason: '' }], version: 'v3' });
    const host = await mountPanel(own);
    api.resetIgnoredDirs.mockResolvedValueOnce(state({ version: 'v4' }));

    button(host, 'ignored-dirs-reset')?.click();
    await flush();

    expect(api.resetIgnoredDirs).toHaveBeenCalledWith('v3', 's1');
    expect(api.saveIgnoredDirs).not.toHaveBeenCalled();
    expect(button(host, 'ignored-dirs-reset')).toBeNull();
  });

  it('offers no reset while the shelf already follows the defaults', async () => {
    const host = await mountPanel();

    expect(button(host, 'ignored-dirs-reset')).toBeNull();
  });

  it('shows a read-only shelf as text with no way to save', async () => {
    const host = await mountPanel(state({ readOnly: true }));

    expect(host.textContent).toContain('This shelf is read-only');
    expect(host.textContent).toContain('@eaDir');
    expect(names(host)).toEqual([]);
    for (const testid of ['ignored-dirs-save', 'ignored-dir-add', 'ignored-dir-remove', 'ignored-dirs-reset']) {
      expect(button(host, testid)).toBeNull();
    }
  });

  it('treats a server in read-only mode the same way', async () => {
    access.writesEnabled = false;
    const host = await mountPanel();

    expect(names(host)).toEqual([]);
    expect(button(host, 'ignored-dirs-save')).toBeNull();
  });

  it('keeps the edits and offers a reload when shelf.json changed elsewhere', async () => {
    const host = await mountPanel(state({ version: 'v1' }));
    type(names(host)[0], 'Thumbs');
    await flush();
    api.saveIgnoredDirs.mockRejectedValueOnce(
      new ApiError('shelf.json changed', { status: 409, code: 'SHELF_CONFIG_CONFLICT' })
    );

    button(host, 'ignored-dirs-save')?.click();
    await flush();

    expect(host.textContent).toContain('changed since this list was loaded');
    expect(names(host)[0].value).toBe('Thumbs');
    expect(host.querySelector('.ignored-dirs-reload')).not.toBeNull();
  });

  it('drops a save answer that arrives after the user switched shelves', async () => {
    const host = await mountPanel(state({ version: 'a1' }));
    type(names(host)[0], 'Thumbs');
    await flush();
    let answerSave: (value: unknown) => void = () => {};
    api.saveIgnoredDirs.mockReturnValueOnce(new Promise((resolve) => { answerSave = resolve; }));
    button(host, 'ignored-dirs-save')?.click();
    await flush();

    api.getIgnoredDirs.mockResolvedValueOnce(state({ dirs: [{ name: 'B-only', reason: '' }], version: 'b1' }));
    shelf.id!.value = 's2';
    await flush();
    answerSave(state({ fromShelfConfig: true, dirs: [{ name: 'Thumbs', reason: '' }], version: 'a2' }));
    await flush();

    expect(names(host).map((input) => input.value)).toEqual(['B-only']);
    expect(host.textContent).not.toContain('Saved.');
    expect(stores.fetchBooks).not.toHaveBeenCalled();
  });
});
