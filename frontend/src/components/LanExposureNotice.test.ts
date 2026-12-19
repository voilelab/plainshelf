// @vitest-environment jsdom
import { createApp, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  shelves: undefined as unknown,
  mobile: false,
  insecure: false,
  prefs: new Map<string, string>()
}));

vi.mock('@/providers/runtime', () => ({ isMobileRuntime: () => state.mobile }));
vi.mock('@/providers/platformCapabilities', () => ({
  getPlatformCapabilities: () => ({ shelves: state.shelves })
}));
vi.mock('@/api/client', () => ({
  isMockApiMode: () => false,
  isInsecurePublicAccess: () => state.insecure
}));
vi.mock('@/storage/preferences', () => ({
  getPreference: (key: string) => state.prefs.get(key) ?? null,
  setPreference: (key: string, value: string | null) => {
    if (value === null) state.prefs.delete(key);
    else state.prefs.set(key, value);
  },
  subscribePreference: () => () => {}
}));

const accessApi = vi.hoisted(() => ({ getServerAccess: vi.fn() }));
vi.mock('@/api/serverAccess', () => accessApi);

import LanExposureNotice from './LanExposureNotice.vue';
import { setLocale } from '@/i18n';

function access(listenAddr: string, loopbackOnly: boolean) {
  return {
    conf_path: '/etc/plainshelf/config.yaml',
    listen_addr: listenAddr,
    loopback_only: loopbackOnly,
    security_mode: 'local_token',
    protect_read: false,
    allowed_origins: [],
    lan_addresses: []
  };
}

const hosts: HTMLElement[] = [];

async function mount() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  hosts.push(host);
  const app = createApp(LanExposureNotice);
  app.mount(host);
  for (let i = 0; i < 4; i++) await Promise.resolve();
  await nextTick();
  return { host, app };
}

const notice = (host: HTMLElement) => host.querySelector('[data-testid="lan-exposure-notice"]');

beforeEach(() => {
  setLocale('en');
  state.shelves = undefined;
  state.mobile = false;
  state.insecure = false;
  state.prefs.clear();
  accessApi.getServerAccess.mockReset();
});

afterEach(() => {
  hosts.splice(0).forEach((host) => host.remove());
});

describe('LanExposureNotice', () => {
  it('warns in plain words when the server listens beyond loopback', async () => {
    accessApi.getServerAccess.mockResolvedValue(access('0.0.0.0:20000', false));
    const { host, app } = await mount();

    expect(notice(host)?.textContent).toContain('PlainShelf has no accounts or passwords');
    expect(notice(host)?.textContent).toContain('Only open it on a network you trust.');
    app.unmount();
  });

  it('shows nothing on a loopback-only server', async () => {
    accessApi.getServerAccess.mockResolvedValue(access('127.0.0.1:20000', true));
    const { host, app } = await mount();

    expect(notice(host)).toBeNull();
    app.unmount();
  });

  it('stays dismissed for the same address and returns for a new one', async () => {
    accessApi.getServerAccess.mockResolvedValue(access('0.0.0.0:20000', false));
    const first = await mount();
    first.host.querySelector<HTMLButtonElement>('[data-testid="lan-exposure-dismiss"]')?.click();
    await nextTick();
    expect(notice(first.host)).toBeNull();
    first.app.unmount();

    const again = await mount();
    expect(notice(again.host)).toBeNull();
    again.app.unmount();

    accessApi.getServerAccess.mockResolvedValue(access('192.168.1.10:20000', false));
    const moved = await mount();
    expect(notice(moved.host)).not.toBeNull();
    moved.app.unmount();
  });

  it('leaves the desktop shell and the mode-none banner alone', async () => {
    accessApi.getServerAccess.mockResolvedValue(access('0.0.0.0:20000', false));
    state.shelves = {};
    const desktop = await mount();
    expect(notice(desktop.host)).toBeNull();
    desktop.app.unmount();

    state.shelves = undefined;
    state.insecure = true;
    const insecure = await mount();
    expect(notice(insecure.host)).toBeNull();
    insecure.app.unmount();

    expect(accessApi.getServerAccess).not.toHaveBeenCalled();
  });
});
