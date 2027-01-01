// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount as mountComponent } from '../../../../testing/mount';

const mocks = vi.hoisted(() => ({
  scan: vi.fn(), parse: vi.fn(), pair: vi.fn(), check: vi.fn(), save: vi.fn(), listener: null as null | ((found: unknown) => void),
  replaceToken: vi.fn(), storedToken: vi.fn(), compare: vi.fn(), moveShelf: vi.fn(), setActive: vi.fn(), reload: vi.fn(),
  available: vi.fn(() => true), entries: [] as Array<Record<string, string>>
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: mocks.available },
  registerPlugin: () => ({ scan: mocks.scan })
}));
vi.mock('@/providers/mobile/localShelf', async (original) => ({
  localShelfErrorKey: (await original<typeof import('@/providers/mobile/localShelf')>()).localShelfErrorKey,
  LocalShelf: { parseLANShareQR: mocks.parse, pairLANShare: mocks.pair, checkSource: mocks.check, compareShareBooks: mocks.compare }
}));
vi.mock('@/features/mobile/utils/moveSharedShelf', () => ({ moveSharedShelf: mocks.moveShelf }));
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
vi.mock('@/providers/mobile/mobileConfig', () => ({
  getShelfEntries: () => mocks.entries,
  newShelfEntry: () => ({ id: 'new' }),
  upsertShelfEntry: mocks.save,
  getShelfEntryToken: mocks.storedToken,
  replaceShelfEntryToken: mocks.replaceToken,
  setActiveShelfEntry: mocks.setActive,
  isPairableEntry: (entry: Record<string, string>) => entry.type === 'dav' && entry.davSource === 'plainshelf'
}));
vi.mock('@/features/mobile/utils/reloadIntoApp', () => ({ reloadIntoApp: mocks.reload }));
import MobileQRImport from './MobileQRImport.vue';
import { setLocale } from '@/i18n';

const one = { id: 'one', name: 'One', url: 'http://192.168.1.20/dav/one/' };
const saved = { id: 'saved', name: 'Mine', type: 'dav', davSource: 'plainshelf', davUrl: one.url.slice(0, -1) };
const scrolledIntoView = vi.fn();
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
function buttons(host: HTMLElement): Array<string | undefined> {
  return [...host.querySelectorAll('button')].map((b) => b.textContent?.trim());
}
async function scanned(reconnect?: Record<string, string>): Promise<HTMLElement> {
  const { host } = mountComponent(MobileQRImport, { props: { reconnect } });
  button(host, 'Scan a LAN share QR code').click();
  await flush();
  return host;
}
beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = function () { scrolledIntoView(this); };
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
  mocks.storedToken.mockResolvedValue('old-token');
  mocks.moveShelf.mockResolvedValue(undefined);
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
  it.each([
    ['unsupported QR version (expected v:1)', 'Update PlainShelf on both devices'],
    ['QR token is missing or invalid', 'not a complete LAN share'],
    ['QR url must be an HTTP(S) URL', 'not a complete LAN share']
  ])('explains the parser rejection without its text: %s', async (reason, shown) => {
    mocks.parse.mockRejectedValue(new Error(`github.com/voilelab/plainshelf/internal/lanshare.Parse: ${reason}`));
    const host = await scanned();
    const alert = host.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain(shown);
    expect(alert).not.toContain('lanshare');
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
  it('explains rejected pasted text in the interface language', async () => {
    setLocale('zh-Hant');
    mocks.parse.mockRejectedValue(new Error('github.com/voilelab/plainshelf/internal/lanshare.Parse: invalid QR JSON'));
    const { host } = mountComponent(MobileQRImport);
    const area = host.querySelector('textarea')!;
    area.value = 'not json';
    area.dispatchEvent(new Event('input'));
    await flush();
    button(host, '預覽書架').click(); await flush();
    const alert = host.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain('請在分享端重新複製分享內容');
    expect(alert).not.toContain('lanshare');
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it('explains an unexpected pairing answer without its text', async () => {
    mocks.pair.mockRejectedValue(new Error('github.com/voilelab/plainshelf/internal/lanshare.Pair: pairing failed: HTTP 500'));
    const { host } = mountComponent(MobileQRImport);
    type(input(host, 'Share address'), '192.168.1.20:20001');
    type(input(host, 'Pairing code'), '123456');
    await flush();
    button(host, 'Pair').click(); await flush();
    const alert = host.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain('That address answered');
    expect(alert).not.toContain('lanshare');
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

  it('refuses a share without the shelf', async () => {
    mocks.entries = [saved];
    mocks.parse.mockResolvedValue({ token: 'secret-token', shelves: [unknown] });
    const host = await scanned(saved);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('does not include the shelf');
    expect(buttons(host)).toEqual(['Cancel']);
  });
});

describe('reconnecting a shelf whose address changed', () => {
  const moved = { ...one, url: 'http://192.168.1.77/dav/one/' };

  beforeEach(() => {
    mocks.entries = [saved];
    mocks.parse.mockResolvedValue({ token: 'secret-token', shelves: [moved] });
  });

  it('recognises the saved token without contacting the new address, then moves on confirmation', async () => {
    mocks.storedToken.mockResolvedValue('secret-token');
    const host = await scanned(saved);
    expect(host.textContent).toContain('the same share at a new address');
    expect(mocks.compare).not.toHaveBeenCalled();
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.moveShelf).not.toHaveBeenCalled();
    button(host, 'Update address').click(); await flush();
    expect(mocks.check).toHaveBeenCalledWith({ source: 'plainshelf', url: moved.url, username: '', secret: 'secret-token' });
    expect(mocks.moveShelf).toHaveBeenCalledWith(saved, moved.url, 'secret-token');
    expect(mocks.save).not.toHaveBeenCalled();
    button(host, 'Open shelf').click(); await flush();
    expect(mocks.setActive).toHaveBeenCalledWith('saved');
  });

  it('shows how many books match when the token changed, and moves only once confirmed', async () => {
    mocks.compare.mockResolvedValue({ books: 12, saved: 10, shared: 9 });
    const host = await scanned(saved);
    expect(host.textContent).toContain('9 of the 10 books');
    expect(mocks.moveShelf).not.toHaveBeenCalled();
    button(host, 'Update address').click(); await flush();
    expect(mocks.moveShelf).toHaveBeenCalledWith(saved, moved.url, 'secret-token');
  });

  it('never sends the saved token to the new address', async () => {
    mocks.compare.mockResolvedValue({ books: 12, saved: 10, shared: 9 });
    const host = await scanned(saved);
    button(host, 'Update address').click(); await flush();
    expect(mocks.compare).toHaveBeenCalledWith({ entryId: 'saved', savedUrl: saved.davUrl, newUrl: moved.url, token: 'secret-token' });
    expect(JSON.stringify([mocks.compare.mock.calls, mocks.check.mock.calls, mocks.moveShelf.mock.calls])).not.toContain('old-token');
  });

  it.each([
    [0, 'None of the 10 books'],
    [2, 'Only 2 of the 10 books']
  ])('offers no move to another shelf with the same ID and %i shared books', async (shared, shown) => {
    mocks.compare.mockResolvedValue({ books: 12, saved: 10, shared });
    const host = await scanned(saved);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(shown);
    expect(buttons(host)).toEqual(['Cancel']);
  });

  it.each([
    [{ books: 12, saved: 0, shared: 0 }, 'no saved book list'],
    [{ books: 0, saved: 10, shared: 0 }, 'has no books to compare']
  ])('explains why %j cannot be judged and leaves it to the user', async (comparison, shown) => {
    mocks.compare.mockResolvedValue(comparison);
    const host = await scanned(saved);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(shown);
    expect(mocks.moveShelf).not.toHaveBeenCalled();
    expect(buttons(host)).toContain('Update address');
  });

  it.each([
    ['is refused', () => mocks.compare.mockResolvedValue({ code: 'SOURCE_UNAUTHORIZED', books: 0, saved: 10, shared: 0 }), 'Wrong token'],
    ['breaks', () => mocks.compare.mockRejectedValue(new Error('secret-token')), 'Could not compare']
  ])('returns to the inputs when the comparison %s', async (_name, arrange, shown) => {
    arrange();
    const host = await scanned(saved);
    const outcome = host.querySelector('.mobile-qr-outcome')!;
    expect(outcome.querySelector('[role="alert"]')?.textContent).toContain(shown);
    expect(outcome.nextElementSibling?.querySelector('textarea')).not.toBeNull();
    expect(scrolledIntoView).toHaveBeenLastCalledWith(outcome);
    expect(host.textContent).not.toContain('secret-token');
    expect(host.querySelector('textarea')).not.toBeNull();
  });

  it('moves nothing when the new address fails its check', async () => {
    mocks.storedToken.mockResolvedValue('secret-token');
    mocks.check.mockResolvedValue({ code: 'SOURCE_UNAVAILABLE', books: 0 });
    const host = await scanned(saved);
    button(host, 'Update address').click(); await flush();
    expect(mocks.moveShelf).not.toHaveBeenCalled();
    expect(buttons(host)).not.toContain('Open shelf');
  });

  it.each([
    ['downloaded books are already kept for the new address', 'already has downloaded books'],
    ['disk full', 'keeps its old address']
  ])('explains a failed move: %s', async (reason, shown) => {
    mocks.storedToken.mockResolvedValue('secret-token');
    mocks.moveShelf.mockRejectedValue(new Error(reason));
    const host = await scanned(saved);
    button(host, 'Update address').click(); await flush();
    const outcome = host.querySelector('.mobile-qr-outcome')!;
    expect(outcome.textContent).toContain(shown);
    expect(outcome.nextElementSibling?.querySelector('textarea')).not.toBeNull();
    expect(scrolledIntoView).toHaveBeenLastCalledWith(outcome);
    expect(buttons(host)).not.toContain('Open shelf');
  });
});
