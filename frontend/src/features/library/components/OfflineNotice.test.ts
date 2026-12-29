// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { mount } from '../../../../testing/mount';

const h = vi.hoisted(() => ({ fetchFolders: vi.fn(), fetchShelves: vi.fn(), refresh: vi.fn() }));
const offlineReason = ref<string | null>(null);
vi.mock('@/features/library/composables/useOfflineReason', () => ({ useOfflineReason: () => ({ offlineReason }) }));
vi.mock('@/features/library/composables/useShelfRefresh', () => ({ useShelfRefresh: () => ({ refresh: h.refresh }) }));
vi.mock('@/composables/useFolderStore', () => ({ useFolderStore: () => ({ fetchFolders: h.fetchFolders }) }));
vi.mock('@/composables/useShelvesStore', () => ({ useShelvesStore: () => ({ fetchShelves: h.fetchShelves }) }));
import OfflineNotice from './OfflineNotice.vue';

const reloadBooks = vi.fn<() => Promise<void>>();

function show(): HTMLElement {
  return mount(OfflineNotice, { props: { reloadBooks } }).host;
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await nextTick();
}

beforeEach(() => {
  offlineReason.value = null;
  h.fetchFolders.mockReset().mockResolvedValue(undefined);
  h.fetchShelves.mockReset().mockResolvedValue(undefined);
  h.refresh.mockReset().mockResolvedValue(undefined);
  reloadBooks.mockReset().mockResolvedValue(undefined);
});

it('stays hidden while the full listing is shown', () => {
  expect(show().textContent).toBe('');
});

it('reloads books, folders and shelves on retry and hides once the full listing is back', async () => {
  offlineReason.value = 'downloadedOnly';
  reloadBooks.mockImplementation(async () => {
    offlineReason.value = null;
  });
  const host = show();
  expect(host.querySelector('[role="status"]')?.textContent).toContain('downloaded');

  host.querySelector('button')!.click();
  await settle();

  expect(reloadBooks).toHaveBeenCalledTimes(1);
  expect(h.fetchFolders).toHaveBeenCalledTimes(1);
  expect(h.fetchShelves).toHaveBeenCalledTimes(1);
  expect(host.textContent).toBe('');
});

it('blocks a second retry while one is running, then offers it again if still offline', async () => {
  offlineReason.value = 'downloadedOnly';
  let finish = () => {};
  reloadBooks.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const host = show();
  const button = host.querySelector('button')!;

  button.click();
  await nextTick();
  expect(button.disabled).toBe(true);

  finish();
  await settle();
  expect(button.disabled).toBe(false);
});

it('rescans the shelf on retry when its source is unreachable', async () => {
  offlineReason.value = 'sourceUnreachable';
  h.refresh.mockImplementation(async () => {
    offlineReason.value = null;
  });
  const host = show();
  expect(host.querySelector('[role="status"]')?.textContent).toContain('last update');

  host.querySelector('button')!.click();
  await settle();

  expect(h.refresh).toHaveBeenCalledTimes(1);
  expect(reloadBooks).not.toHaveBeenCalled();
  expect(host.textContent).toBe('');
});
