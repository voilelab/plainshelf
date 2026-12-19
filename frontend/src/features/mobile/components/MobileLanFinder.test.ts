// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount as mountComponent } from '../../../../testing/mount';

type NearbyLanShares = { shares: Array<Record<string, unknown>>; failed: boolean };

const mocks = vi.hoisted(() => ({
  listener: null as null | ((found: NearbyLanShares) => void),
  remove: vi.fn(() => Promise.resolve()),
  start: vi.fn(() => Promise.resolve()),
  stop: vi.fn(() => Promise.resolve())
}));
vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    addListener: (_event: string, fn: (found: NearbyLanShares) => void) => {
      mocks.listener = fn;
      return Promise.resolve({ remove: mocks.remove });
    },
    startDiscovery: mocks.start,
    stopDiscovery: mocks.stop
  })
}));
import MobileLanFinder from './MobileLanFinder.vue';
import { setLocale } from '@/i18n';

const desk = { name: 'PlainShelf (desk)', host: '192.168.1.20', port: 20001, path: '/dav/' };
const laptop = { name: 'PlainShelf (laptop)', host: '192.168.1.31', port: 20001, path: '/dav/' };

async function flush(): Promise<void> { await new Promise((r) => setTimeout(r)); }

async function mounted(onPick = vi.fn()) {
  const view = mountComponent(MobileLanFinder, { props: { onPick } });
  await flush();
  return { ...view, onPick };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listener = null;
  setLocale('en');
});
afterEach(() => vi.useRealTimers());

describe('Android nearby LAN shares', () => {
  it('searches only while mounted', async () => {
    const { unmount } = await mounted();
    expect(mocks.start).toHaveBeenCalledOnce();
    expect(mocks.stop).not.toHaveBeenCalled();
    unmount();
    expect(mocks.stop).toHaveBeenCalledOnce();
    expect(mocks.remove).toHaveBeenCalledOnce();
  });

  it('says it is searching, then that nothing was found, and lists no share', async () => {
    vi.useFakeTimers();
    const view = mountComponent(MobileLanFinder);
    await vi.runOnlyPendingTimersAsync();
    mocks.listener?.({ shares: [], failed: false });
    await vi.advanceTimersByTimeAsync(0);
    expect(view.host.textContent).toContain('No share found');
    expect(view.host.querySelectorAll('li')).toHaveLength(0);
  });

  it('fills the share root of the one share found', async () => {
    const { host, onPick } = await mounted();
    mocks.listener?.({ shares: [desk], failed: false });
    await flush();
    const buttons = host.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toContain('PlainShelf (desk)');
    expect(buttons[0].textContent).toContain('192.168.1.20:20001');
    buttons[0].click();
    expect(onPick).toHaveBeenCalledWith('http://192.168.1.20:20001/dav/');
  });

  it('lists every share and drops one that is lost', async () => {
    const { host } = await mounted();
    mocks.listener?.({ shares: [desk, laptop], failed: false });
    await flush();
    expect(host.querySelectorAll('li')).toHaveLength(2);
    mocks.listener?.({ shares: [laptop], failed: false });
    await flush();
    expect(host.querySelectorAll('li')).toHaveLength(1);
    expect(host.textContent).not.toContain('desk');
  });

  it('explains a failed search and leaves manual entry to the form', async () => {
    const { host } = await mounted();
    mocks.listener?.({ shares: [], failed: true });
    await flush();
    expect(host.textContent).toContain('could not search the network');
    expect(host.querySelectorAll('button')).toHaveLength(0);
  });
});
