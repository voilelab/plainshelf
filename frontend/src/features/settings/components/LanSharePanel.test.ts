// @vitest-environment jsdom
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import LanSharePanel from './LanSharePanel.vue';
import { mount } from '#testing/mount';
import { bindWails, emitWails, unbindWails } from '#testing/wailsRuntime';
import { setLocale } from '@/i18n';
import { useShelvesStore } from '@/composables/useShelvesStore';
import type { DesktopLANShareStatus, setDesktopLANShare } from '@/api/desktop';

vi.mock('@wailsio/runtime', () => import('#testing/wailsRuntime'));

type DesktopLANShareParams = Parameters<typeof setDesktopLANShare>[0];

function offStatus(): DesktopLANShareStatus {
  return {
    enabled: false,
    running: false,
    host: '192.168.1.20',
    addresses: ['192.168.1.20'],
    shelves: [
      { id: 'a', name: 'Shelf A', shared: false },
      { id: 'b', name: 'Shelf B', shared: false }
    ],
    url: '',
    token: '',
    qr_code: '',
    share_text: '',
    error: '',
    keep_awake: false,
    keep_awake_available: false,
    pairing: { state: '', code: '', expires_at: 0, device: '' }
  };
}

function installBinding(state: DesktopLANShareStatus) {
  const setLANShare = vi.fn(async (params: DesktopLANShareParams) => {
    state.enabled = params.enabled;
    state.running = params.enabled;
    state.host = params.host;
    state.keep_awake = params.keepAwake;
    state.shelves = state.shelves.map((s) => ({
      ...s,
      shared: params.shelfIDs.includes(s.id)
    }));
    state.url = params.enabled ? 'http://192.168.1.20:20001/dav/' : '';
    state.token = params.enabled ? 'tok' : '';
    state.qr_code = params.enabled ? 'data:image/png;base64,AAAA' : '';
    state.share_text = params.enabled ? '{"v":1}' : '';
    return { ...state };
  });
  const getLANShare = vi.fn(async () => ({ ...state }));
  const startPairing = vi.fn(async () => {
    state.pairing = { state: 'active', code: '042517', expires_at: Date.now() + 180_000, device: '' };
    return { ...state };
  });
  bindWails({
    DesktopApp: { GetLANShare: getLANShare, SetLANShare: setLANShare, StartLANSharePairing: startPairing }
  });
  Object.assign(window, { __PLAINSHELF_DESKTOP__: true });
  return { setLANShare, getLANShare, startPairing };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  }
}

function click(host: HTMLElement, testid: string): void {
  const input = host.querySelector<HTMLInputElement>(`[data-testid="${testid}"]`);
  if (!input) throw new Error(`${testid} is missing`);
  input.click();
}

beforeEach(() => {
  setLocale('en');
});

afterEach(() => {
  unbindWails();
  delete (window as unknown as { __PLAINSHELF_DESKTOP__?: unknown }).__PLAINSHELF_DESKTOP__;
});

describe('LanSharePanel', () => {
  it('starts off with nothing shown but the switch', async () => {
    installBinding(offStatus());
    const { host } = mount(LanSharePanel);
    await settle();

    const toggle = host.querySelector<HTMLInputElement>('[data-testid="lan-share-enabled"]');
    expect(toggle?.checked).toBe(false);
    expect(host.querySelector('[data-testid="lan-share-shelf-a"]')).toBeNull();
    expect(host.querySelector('[data-testid="lan-share-connect"]')).toBeNull();
  });

  it('turning it on shares no shelf until one is ticked, and shows how to connect', async () => {
    const { setLANShare } = installBinding(offStatus());
    const { host } = mount(LanSharePanel);
    await settle();

    click(host, 'lan-share-enabled');
    await settle();
    expect(setLANShare).toHaveBeenLastCalledWith({
      enabled: true,
      host: '192.168.1.20',
      shelfIDs: [],
      keepAwake: false
    });
    expect(host.textContent).toContain('No shelf is ticked');
    expect(host.querySelector('[data-testid="lan-share-url"]')?.textContent).toBe(
      'http://192.168.1.20:20001/dav/'
    );
    const token = host.querySelector('[data-testid="lan-share-token"]');
    expect(token?.textContent).not.toContain('tok');
    token?.querySelector('button')?.click();
    await settle();
    expect(token?.textContent).toBe('tok');
    expect(host.querySelector<HTMLImageElement>('.lan-share-qr')?.src).toContain('data:image/png');

    click(host, 'lan-share-shelf-b');
    await settle();
    expect(setLANShare).toHaveBeenLastCalledWith({
      enabled: true,
      host: '192.168.1.20',
      shelfIDs: ['b'],
      keepAwake: false
    });

    click(host, 'lan-share-enabled');
    await settle();
    expect(setLANShare).toHaveBeenLastCalledWith({
      enabled: false,
      host: '192.168.1.20',
      shelfIDs: ['b'],
      keepAwake: false
    });
    expect(host.querySelector('[data-testid="lan-share-connect"]')).toBeNull();
  });

  it('hides the keep-awake option where the computer cannot offer it', async () => {
    installBinding({ ...offStatus(), enabled: true, running: true });
    const { host } = mount(LanSharePanel);
    await settle();
    expect(host.querySelector('[data-testid="lan-share-keep-awake"]')).toBeNull();
  });

  it('sends the keep-awake choice and keeps it on later changes', async () => {
    const { setLANShare } = installBinding({
      ...offStatus(),
      enabled: true,
      running: true,
      keep_awake_available: true
    });
    const { host } = mount(LanSharePanel);
    await settle();

    click(host, 'lan-share-keep-awake');
    await settle();
    expect(setLANShare).toHaveBeenLastCalledWith({
      enabled: true,
      host: '192.168.1.20',
      shelfIDs: [],
      keepAwake: true
    });
    expect(
      host.querySelector<HTMLInputElement>('[data-testid="lan-share-keep-awake"]')?.checked
    ).toBe(true);

    click(host, 'lan-share-shelf-a');
    await settle();
    expect(setLANShare).toHaveBeenLastCalledWith({
      enabled: true,
      host: '192.168.1.20',
      shelfIDs: ['a'],
      keepAwake: true
    });
  });

  it('copies the share text for a device without a camera', async () => {
    installBinding(offStatus());
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { host } = mount(LanSharePanel);
    await settle();
    click(host, 'lan-share-enabled');
    await settle();

    click(host, 'lan-share-copy');
    await settle();
    expect(writeText).toHaveBeenCalledWith('{"v":1}');
    expect(host.querySelector('[data-testid="lan-share-copy"]')?.textContent).toContain('Copied');
  });

  it('follows a stop made from the menu bar', async () => {
    const state = offStatus();
    const { setLANShare } = installBinding(state);
    const { host } = mount(LanSharePanel);
    await settle();
    click(host, 'lan-share-enabled');
    await settle();
    expect(host.querySelector('[data-testid="lan-share-connect"]')).not.toBeNull();

    emitWails('lan-share-changed', { ...state, enabled: false, running: false, url: '', token: '' });
    await settle();

    expect(host.querySelector<HTMLInputElement>('[data-testid="lan-share-enabled"]')?.checked).toBe(
      false
    );
    expect(host.querySelector('[data-testid="lan-share-connect"]')).toBeNull();
    expect(setLANShare).toHaveBeenCalledTimes(1);
  });

  it('shows why the switch did not turn on', async () => {
    const state = offStatus();
    const { setLANShare, getLANShare } = installBinding(state);
    setLANShare.mockRejectedValueOnce('listen tcp 192.168.1.20:20001: address already in use');
    const { host } = mount(LanSharePanel);
    await settle();

    click(host, 'lan-share-enabled');
    await settle();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('address already in use');
    expect(getLANShare).toHaveBeenCalledTimes(2);
    expect(host.querySelector<HTMLInputElement>('[data-testid="lan-share-enabled"]')?.checked).toBe(
      false
    );
  });

  it('re-reads the shelf list when the shelves panel changes it', async () => {
    const state = offStatus();
    const { getLANShare } = installBinding(state);
    const { host } = mount(LanSharePanel);
    await settle();
    click(host, 'lan-share-enabled');
    await settle();
    expect(host.querySelector('[data-testid="lan-share-shelf-c"]')).toBeNull();

    state.shelves = [...state.shelves, { id: 'c', name: 'Shelf C', shared: false }];
    const { shelves } = useShelvesStore();
    shelves.value = [...shelves.value];
    await settle();

    expect(getLANShare).toHaveBeenCalledTimes(2);
    expect(host.querySelector('[data-testid="lan-share-shelf-c"]')).not.toBeNull();
  });

  it('shows a one-time pairing code with a countdown, then its outcome', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    try {
      const state = { ...offStatus(), enabled: true, running: true, url: 'http://192.168.1.20:20001/dav/' };
      const { startPairing } = installBinding(state);
      const { host } = mount(LanSharePanel);
      await settle();
      expect(host.querySelector('[data-testid="lan-share-pair-code"]')).toBeNull();

      click(host, 'lan-share-pair');
      await settle();
      expect(startPairing).toHaveBeenCalledTimes(1);
      expect(host.querySelector('[data-testid="lan-share-pair-code"]')?.textContent?.trim()).toBe('042 517');
      expect(host.querySelector('[data-testid="lan-share-pairing"]')?.textContent).toContain('3:00');

      vi.advanceTimersByTime(61_000);
      await settle();
      expect(host.querySelector('[data-testid="lan-share-pairing"]')?.textContent).toContain('1:59');

      emitWails('lan-share-changed', { ...state, pairing: { state: 'voided', code: '', expires_at: 0, device: '' } });
      await settle();
      expect(host.querySelector('[data-testid="lan-share-pair-code"]')).toBeNull();
      expect(host.querySelector('[data-testid="lan-share-pair-result"]')?.textContent).toContain('voided');

      emitWails('lan-share-changed', { ...state, pairing: { state: 'paired', code: '', expires_at: 0, device: '192.168.1.42' } });
      await settle();
      expect(host.querySelector('[data-testid="lan-share-pair-result"]')?.textContent).toContain('192.168.1.42');

      emitWails('lan-share-changed', { ...state, pairing: { state: 'expired', code: '', expires_at: 0, device: '' } });
      await settle();
      expect(host.querySelector('[data-testid="lan-share-pair-result"]')?.textContent).toContain('expired');
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers pairing only while sharing runs', async () => {
    installBinding({ ...offStatus(), enabled: true, running: false });
    const { host } = mount(LanSharePanel);
    await settle();
    expect(host.querySelector('[data-testid="lan-share-pair"]')).toBeNull();
  });
});
