// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount as mountComponent } from '../../../../testing/mount';

const mocks = vi.hoisted(() => ({
  scan: vi.fn(), parse: vi.fn(), pair: vi.fn(), check: vi.fn(), save: vi.fn(), listener: null as null | ((found: unknown) => void),
  replaceToken: vi.fn(), setActive: vi.fn(), reload: vi.fn(),
  available: vi.fn(() => true), entries: [] as Array<Record<string, string>>
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: mocks.available },
  registerPlugin: () => ({ scan: mocks.scan })
}));
vi.mock('@/providers/localShelf', () => ({ LocalShelf: { parseLANShareQR: mocks.parse, pairLANShare: mocks.pair, checkSource: mocks.check } }));
vi.mock('@/features/mobile/utils/lanShare', () => ({
  LanShare: {
    addListener: vi.fn(async (_event: string, fn: (found: unknown) => void) => {
      mocks.listener = fn;
      return { remove: vi.fn(async () => {}) };
    }),
    startDiscovery: vi.fn(async () => {}),
    stopDiscovery: vi.fn(async () => {})
  }
}));
vi.mock('@/providers/mobileConfig', () => ({
  getShelfEntries: () => mocks.entries,
  newShelfEntry: () => ({ id: 'new' }),
  upsertShelfEntry: mocks.save,
  replaceShelfEntryToken: mocks.replaceToken,
  setActiveShelfEntry: mocks.setActive,
  isPairableEntry: (entry: Record<string, string>) => entry.type === 'dav' && entry.davSource === 'plainshelf'
}));
vi.mock('@/features/mobile/utils/reloadIntoApp', () => ({ reloadIntoApp: mocks.reload }));
import MobileQRImport from './MobileQRImport.vue';
import { setLocale } from '@/i18n';

const one = { id: 'one', name: 'One', url: 'http://192.168.1.20/dav/one/' };
const saved = { id: 'saved', name: 'Mine', type: 'dav', davSource: 'plainshelf', davUrl: one.url.slice(0, -1) };
afterEach(() => vi.restoreAllMocks());
async function flush(): Promise<void> { await new Promise((r) => setTimeout(r)); }
function input(host: HTMLElement, label: string): HTMLInputElement {
  const found = [...host.querySelectorAll('label')].find((l) => l.textContent?.trim() === label);
  const el = found && host.querySelector<HTMLInputElement>(`[id="${found.htmlFor}"]`);
  if (!el) throw new Error(`missing ${label}`);
  return el;
}
function type(el: HTMLInputElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input'));
}
function button(host: HTMLElement, label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
  if (!found) throw new Error(`missing ${label}`);
  return found;
}
async function scanned(reconnect?: Record<string, string>): Promise<HTMLElement> {
  const { host } = mountComponent(MobileQRImport, { props: { reconnect } });
  button(host, 'Scan a LAN share QR code').click();
  await flush();
  return host;
}
beforeEach(() => {
  vi.clearAllMocks();
  setLocale('en');
  mocks.available.mockReturnValue(true);
  mocks.entries = [];
  mocks.scan.mockResolvedValue({ cancelled: false, text: 'private JSON' });
  mocks.parse.mockResolvedValue({ token: 'secret-token', shelves: [one] });
  mocks.pair.mockResolvedValue({ token: 'secret-token', shelves: [one] });
  mocks.check.mockResolvedValue({ books: 2 });
  mocks.save.mockResolvedValue(undefined);
  mocks.replaceToken.mockResolvedValue(undefined);
  mocks.setActive.mockResolvedValue(undefined);
});

describe('Android QR import', () => {
  it('previews without connecting or storing, then checks and saves secret separately on confirmation', async () => {
    const host = await scanned();
    expect(mocks.parse).toHaveBeenCalledWith({ text: 'private JSON' });
    expect(host.textContent).toContain(one.url);
    expect(host.textContent).not.toContain('secret-token');
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
    button(host, 'Import shelves').click(); await flush();
    expect(mocks.check).toHaveBeenCalledWith({ source: 'plainshelf', url: one.url, username: '', secret: 'secret-token' });
    expect(mocks.save).toHaveBeenCalledWith({ id: 'new', type: 'dav', name: 'One', davSource: 'plainshelf', davUrl: one.url }, 'secret-token');
    expect(host.textContent).toContain('Added');
    expect(host.textContent).not.toContain('secret-token');
  });
  it('cancels scanning without parsing or saving', async () => {
    mocks.scan.mockResolvedValue({ cancelled: true });
    await scanned();
    expect(mocks.parse).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it('discards a cancelled preview', async () => {
    const host = await scanned();
    button(host, 'Cancel').click(); await flush();
    expect(host.textContent).not.toContain(one.url);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.check).not.toHaveBeenCalled();
  });
  it.each(['unsupported QR version (expected v:1)', 'QR token is missing or invalid', 'QR url must be an HTTP(S) URL'])('shows shared parser rejection: %s', async (reason) => {
    mocks.parse.mockRejectedValue(new Error(reason));
    const host = await scanned();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(reason);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.check).not.toHaveBeenCalled();
  });
  it('handles missing native capability and scanner failure without exposing exception data', async () => {
    const logs = ['log', 'warn', 'error'].map((method) =>
      vi.spyOn(console, method as 'log' | 'warn' | 'error').mockImplementation(() => {})
    );
    mocks.available.mockReturnValue(false);
    const host = await scanned();
    expect(mocks.scan).not.toHaveBeenCalled();
    expect(host.textContent).toContain('unavailable');
    mocks.available.mockReturnValue(true);
    mocks.scan.mockRejectedValue(new Error('secret-token'));
    button(host, 'Scan a LAN share QR code').click(); await flush();
    expect(host.textContent).toContain('Could not scan');
    expect(host.textContent).not.toContain('secret-token');
    expect(mocks.save).not.toHaveBeenCalled();
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });
  it('replaces the token of an existing URL and continues after individual failures', async () => {
    mocks.entries = [saved];
    mocks.parse.mockResolvedValue({ token: 'secret-token', shelves: [one, { ...one, id: 'two', name: 'Two', url: one.url + 'two/' }, { ...one, id: 'three', name: 'Three', url: one.url + 'three/' }] });
    mocks.check.mockResolvedValueOnce({ books: 2 }).mockResolvedValueOnce({ code: 'SOURCE_UNAUTHORIZED', books: 0 }).mockResolvedValueOnce({ books: 3 });
    const host = await scanned();
    expect(host.textContent).toContain('Replaces the token');
    button(host, 'Import shelves').click(); await flush();
    expect(mocks.check).toHaveBeenCalledTimes(3);
    expect(mocks.replaceToken.mock.calls).toEqual([['saved', 'secret-token']]);
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('Token updated');
    expect(host.textContent).toContain('Wrong token');
    expect(host.textContent).toContain('Added');
  });
  it('does not save a failed check or expose an exception containing the token', async () => {
    mocks.check.mockRejectedValue(new Error('secret-token'));
    const host = await scanned();
    button(host, 'Import shelves').click(); await flush();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Could not import');
    expect(host.textContent).not.toContain('secret-token');
  });
  it('previews pasted share text without the camera, then clears it', async () => {
    const { host } = mountComponent(MobileQRImport);
    const area = host.querySelector('textarea')!;
    expect(button(host, 'Preview shelves').disabled).toBe(true);
    area.value = '  private JSON\n';
    area.dispatchEvent(new Event('input'));
    await flush();
    button(host, 'Preview shelves').click(); await flush();
    expect(mocks.scan).not.toHaveBeenCalled();
    expect(mocks.parse).toHaveBeenCalledWith({ text: 'private JSON' });
    expect(host.textContent).toContain(one.url);
    expect(area.value).toBe('');
    expect(mocks.check).not.toHaveBeenCalled();
    button(host, 'Import shelves').click(); await flush();
    expect(mocks.save).toHaveBeenCalledWith({ id: 'new', type: 'dav', name: 'One', davSource: 'plainshelf', davUrl: one.url }, 'secret-token');
  });
  it('shows a parser rejection of pasted text', async () => {
    mocks.parse.mockRejectedValue(new Error('invalid QR JSON'));
    const { host } = mountComponent(MobileQRImport);
    const area = host.querySelector('textarea')!;
    area.value = 'not json';
    area.dispatchEvent(new Event('input'));
    await flush();
    button(host, 'Preview shelves').click(); await flush();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('invalid QR JSON');
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it('drops a scan answering after the form is closed', async () => {
    let resolve!: (value: { cancelled: boolean; text: string }) => void;
    mocks.scan.mockReturnValue(new Promise((r) => { resolve = r; }));
    const mounted = mountComponent(MobileQRImport);
    button(mounted.host, 'Scan a LAN share QR code').click();
    mounted.unmount();
    resolve({ cancelled: false, text: 'private JSON' }); await flush();
    expect(mocks.parse).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it('pairs with an address and code, then imports through the same preview and confirmation', async () => {
    const { host } = mountComponent(MobileQRImport);
    expect(button(host, 'Pair').disabled).toBe(true);
    type(input(host, 'Share address'), ' 192.168.1.20:20001 ');
    type(input(host, 'Pairing code'), '123 456');
    await flush();
    button(host, 'Pair').click(); await flush();
    expect(mocks.pair).toHaveBeenCalledWith({ address: '192.168.1.20:20001', code: '123 456' });
    expect(host.textContent).toContain(one.url);
    expect(host.textContent).not.toContain('secret-token');
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
    button(host, 'Import shelves').click(); await flush();
    expect(mocks.check).toHaveBeenCalledWith({ source: 'plainshelf', url: one.url, username: '', secret: 'secret-token' });
    expect(mocks.save).toHaveBeenCalledWith({ id: 'new', type: 'dav', name: 'One', davSource: 'plainshelf', davUrl: one.url }, 'secret-token');
  });
  it('fills the address from a share found on the network', async () => {
    const { host } = mountComponent(MobileQRImport);
    await flush();
    mocks.listener?.({ shares: [{ name: 'PlainShelf (desk)', host: '192.168.1.20', port: 20001, path: '/dav/' }], failed: false });
    await flush();
    button(host, 'PlainShelf (desk)192.168.1.20:20001').click(); await flush();
    expect(input(host, 'Share address').value).toBe('http://192.168.1.20:20001/dav/');
  });
  it.each([
    ['pairing code is wrong', 'That code is wrong'],
    ['no pairing code is waiting at that address', 'No code is waiting'],
    ['could not reach the share at that address', 'Could not reach the share'],
    ["enter the share's IP address, such as 192.168.1.20:20001", "Enter the share's IP address"]
  ])('explains a pairing refusal: %s', async (reason, shown) => {
    mocks.pair.mockRejectedValue(new Error(reason));
    const { host } = mountComponent(MobileQRImport);
    type(input(host, 'Share address'), '192.168.1.20');
    type(input(host, 'Pairing code'), '654321');
    await flush();
    button(host, 'Pair').click(); await flush();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(shown);
    expect(host.textContent).not.toContain('654321');
    expect(mocks.save).not.toHaveBeenCalled();
  });
});

describe('the scan, paste and pairing inputs', () => {
  const shown = (host: HTMLElement) => host.querySelector('textarea') !== null;

  it('give way to the preview, return empty on cancel, and stay away once everything is saved', async () => {
    const { host } = mountComponent(MobileQRImport);
    type(input(host, 'Share address'), '192.168.1.20');
    type(input(host, 'Pairing code'), '123456');
    await flush();
    button(host, 'Pair').click(); await flush();
    expect(shown(host)).toBe(false);
    button(host, 'Cancel').click(); await flush();
    expect(input(host, 'Pairing code').value).toBe('');
    button(host, 'Scan a LAN share QR code').click(); await flush();
    button(host, 'Import shelves').click(); await flush();
    expect(host.textContent).toContain('Added');
    expect(shown(host)).toBe(false);
  });

  it('come back when a shelf failed, so it can be retried', async () => {
    mocks.check.mockResolvedValue({ code: 'SOURCE_UNAVAILABLE', books: 0 });
    const host = await scanned();
    button(host, 'Import shelves').click(); await flush();
    expect(shown(host)).toBe(true);
  });
});

describe('reconnecting a saved shelf', () => {
  const sibling = { ...saved, id: 'sibling', davUrl: 'http://192.168.1.20/dav/two/' };
  const two = { id: 'two', name: 'Two', url: sibling.davUrl };
  const unknown = { id: 'three', name: 'Three', url: 'http://192.168.1.20/dav/three/' };

  it('starts from the saved address', () => {
    const { host } = mountComponent(MobileQRImport, { props: { reconnect: { ...saved, davUrl: 'http://192.168.1.20:20001/dav/one/' } } });
    expect(input(host, 'Share address').value).toBe('192.168.1.20:20001');
  });

  it('updates every saved shelf of the share, adds none, then opens the chosen one', async () => {
    mocks.entries = [sibling, saved];
    mocks.parse.mockResolvedValue({ token: 'secret-token', shelves: [two, one, unknown] });
    const host = await scanned(saved);
    expect(host.textContent).not.toContain('Three');
    expect(mocks.replaceToken).not.toHaveBeenCalled();
    button(host, 'Update token').click(); await flush();
    expect(mocks.replaceToken.mock.calls).toEqual([['sibling', 'secret-token'], ['saved', 'secret-token']]);
    expect(mocks.save).not.toHaveBeenCalled();
    button(host, 'Open shelf').click(); await flush();
    expect(mocks.setActive).toHaveBeenCalledWith('saved');
    expect(mocks.reload).toHaveBeenCalled();
  });

  it.each([{ code: 'SOURCE_UNAUTHORIZED', books: 0 }, { code: 'SOURCE_UNAVAILABLE', books: 0 }])('keeps the old token when the check answers %j', async (check) => {
    mocks.entries = [saved];
    mocks.check.mockResolvedValue(check);
    const host = await scanned(saved);
    button(host, 'Update token').click(); await flush();
    expect(mocks.replaceToken).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain('Open shelf');
  });

  it.each([
    ['a different address', { ...one, url: 'http://192.168.1.77/dav/one/' }, 'different address'],
    ['another shelf', unknown, 'does not include the shelf']
  ])('refuses a share with %s', async (_name, shelf, shown) => {
    mocks.entries = [saved];
    mocks.parse.mockResolvedValue({ token: 'secret-token', shelves: [shelf] });
    const host = await scanned(saved);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(shown);
    expect([...host.querySelectorAll('button')].map((b) => b.textContent?.trim())).not.toContain('Update token');
  });
});
