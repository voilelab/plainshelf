// @vitest-environment jsdom
import { effectScope, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShelfInfo } from '@/api/shelves';

const shelves = ref<ShelfInfo[]>([]);
const loaded = ref(true);
const platform = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock('@/composables/useShelvesStore', () => ({
  useShelvesStore: () => ({
    shelves,
    loading: ref(false),
    loaded,
    error: ref(''),
    selectedShelfID: ref(''),
    selectShelf: vi.fn()
  })
}));
vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => platform.value }));
vi.mock('@/platform/shell', () => ({ getShell: () => undefined }));

const { setLocale } = await import('@/i18n');
const { useShelfPicker } = await import('./useShelfPicker');

const local: ShelfInfo = { id: 'default_shelf', name: 'Default Shelf', kind: 'local' };
const remote = (id: string): ShelfInfo => ({ id, name: 'Default Shelf', kind: 'virtual' });

const listShelfDetails = vi.fn();
let scope = effectScope();

async function origins(): Promise<(string | undefined)[]> {
  const picker = scope.run(() => useShelfPicker({ onServerShelfSelected: vi.fn() }))!;
  await vi.waitFor(() => expect(listShelfDetails).toHaveBeenCalled());
  await Promise.resolve();
  await Promise.resolve();
  expect(picker.items.value.map((item) => item.name)).toEqual(shelves.value.map((shelf) => shelf.name));
  expect(picker.items.value.map((item) => item.id)).toEqual(shelves.value.map((shelf) => shelf.id));
  return picker.items.value.map((item) => item.originLabel);
}

function details(urls: Record<string, string>) {
  return [
    { id: local.id, source: '', url: '' },
    ...Object.entries(urls).map(([id, url]) => ({ id, source: 'plainshelf', url }))
  ];
}

beforeEach(() => {
  setLocale('en');
  scope = effectScope();
  listShelfDetails.mockReset();
  platform.value = { shelves: { listShelfDetails } };
});
afterEach(() => scope.stop());

describe('useShelfPicker placeholder', () => {
  it('says no shelf is configured only once the list has loaded', () => {
    shelves.value = [];
    loaded.value = false;
    const picker = scope.run(() => useShelfPicker({ onServerShelfSelected: vi.fn() }))!;
    expect(picker.placeholder.value).toBe('Loading shelves...');

    loaded.value = true;
    expect(picker.placeholder.value).toBe('No shelves configured');
  });
});

describe('useShelfPicker origin labels', () => {
  it('shows the host of a remote shelf and nothing on a local one', async () => {
    shelves.value = [local, remote('r1')];
    listShelfDetails.mockResolvedValue(details({ r1: 'http://192.168.1.5:20001/dav/default_shelf/' }));

    expect(await origins()).toEqual([undefined, 'Remote · 192.168.1.5:20001']);
  });

  it('separates same-named remote shelves by host', async () => {
    shelves.value = [remote('r1'), remote('r2')];
    listShelfDetails.mockResolvedValue(details({ r1: 'http://a.local/dav/x/', r2: 'http://b.local/dav/x/' }));

    expect(await origins()).toEqual(['Remote · a.local', 'Remote · b.local']);
  });

  it('adds the shelf ID when name and host are both the same', async () => {
    shelves.value = [remote('r1'), remote('r2')];
    listShelfDetails.mockResolvedValue(details({ r1: 'http://a.local/dav/x/', r2: 'http://a.local/dav/y/' }));

    expect(await origins()).toEqual(['Remote · a.local · r1', 'Remote · a.local · r2']);
  });

  it('reads the details again when the shelf list is refreshed', async () => {
    shelves.value = [local];
    listShelfDetails.mockResolvedValue(details({}));
    const picker = scope.run(() => useShelfPicker({ onServerShelfSelected: vi.fn() }))!;

    listShelfDetails.mockResolvedValue(details({ r1: 'http://a.local/dav/x/' }));
    shelves.value = [local, remote('r1')];

    await vi.waitFor(() => expect(picker.items.value[1]?.originLabel).toBe('Remote · a.local'));
  });
});
