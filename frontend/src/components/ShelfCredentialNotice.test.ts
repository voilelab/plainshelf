// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { ShelfInfo } from '@/api/shelves';
import { registerShell, type RuntimeShell } from '@/providers/shell';
import { mount } from '../../testing/mount';

const h = vi.hoisted(() => ({ fetchShelves: vi.fn() }));
const loading = ref(false);
const selectedShelf = ref<ShelfInfo>();
vi.mock('@/composables/useBookStore', () => ({ useBookStore: () => ({ loading }) }));
vi.mock('@/composables/useShelvesStore', () => ({
  useShelvesStore: () => ({ selectedShelf, fetchShelves: h.fetchShelves })
}));
const platform = vi.hoisted(() => ({ shelves: undefined as unknown }));
vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => platform }));
import ShelfCredentialNotice from './ShelfCredentialNotice.vue';

const refused: ShelfInfo = { id: 's', name: 'S', readOnly: true, kind: 'virtual', credentialRefused: true };

async function show(shelf: ShelfInfo): Promise<HTMLElement> {
  selectedShelf.value = shelf;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:path(.*)*', component: { template: '<div />' } }]
  });
  await router.push('/books?mobile-shell-preview=1');
  const { host } = mount(ShelfCredentialNotice, { plugins: [router] });
  await nextTick();
  return host;
}

beforeEach(() => {
  h.fetchShelves.mockReset();
  loading.value = false;
  registerShell({ shelfReconnectTo: () => ({ path: '/fix' }) } as unknown as RuntimeShell);
});
afterEach(() => registerShell(null));

it('links a refused shelf to reconnecting and keeps the query', async () => {
  const host = await show(refused);
  expect(host.querySelector('a')?.getAttribute('href')).toBe('/fix?mobile-shell-preview=1');
});

it('links to the reconnect dialog in Settings on the desktop', async () => {
  registerShell(null);
  platform.shelves = { reconnectShelf: vi.fn() };
  const host = await show(refused);
  platform.shelves = undefined;
  expect(host.querySelector('a')?.getAttribute('href')).toBe(
    '/settings?mobile-shell-preview=1&tab=shelves&reconnect=s'
  );
});

it('stays hidden while the token is accepted or the shell cannot reconnect', async () => {
  expect((await show({ ...refused, credentialRefused: undefined })).textContent).toBe('');
  registerShell(null);
  expect((await show(refused)).textContent).toBe('');
});

it('asks for the shelf state again once a virtual listing settles', async () => {
  await show({ ...refused, credentialRefused: undefined });
  loading.value = true;
  await nextTick();
  expect(h.fetchShelves).not.toHaveBeenCalled();
  loading.value = false;
  await nextTick();
  expect(h.fetchShelves).toHaveBeenCalledTimes(1);
});
