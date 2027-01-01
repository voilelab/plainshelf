// @vitest-environment jsdom
import { createApp, h, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  checkSource: vi.fn(),
  upsertShelfEntry: vi.fn(),
  listServerShelves: vi.fn(),
  nearby: null as null | ((found: { shares: unknown[]; failed: boolean }) => void)
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  registerPlugin: () => ({
    addListener: (_event: string, fn: (found: { shares: unknown[]; failed: boolean }) => void) => {
      mocks.nearby = fn;
      return Promise.resolve({ remove: () => Promise.resolve() });
    },
    startDiscovery: () => Promise.resolve(),
    stopDiscovery: () => Promise.resolve()
  })
}));
vi.mock('@capacitor/browser', () => ({ Browser: { open: vi.fn(), close: vi.fn() } }));
vi.mock('@/providers/mobile/localShelf', () => ({ LocalShelf: { checkSource: mocks.checkSource } }));
vi.mock('@/providers/mobile/mobileConfig', () => ({
  getShelfEntryToken: vi.fn(() => Promise.resolve('')),
  newShelfEntry: (type: string) => ({ id: 'new-entry', type, name: '' }),
  upsertShelfEntry: mocks.upsertShelfEntry
}));
vi.mock('@/api/shelves', () => ({ listServerShelves: mocks.listServerShelves }));
vi.mock('@/features/mobile/utils/reloadIntoApp', () => ({ reloadIntoApp: vi.fn() }));

import MobileShelfForm from './MobileShelfForm.vue';
import { ApiError } from '@/api/client';
import { setLocale } from '@/i18n';
import type { ShelfEntry } from '@/providers/mobile/mobileConfig';

let mounted: { app: App; host: HTMLElement } | null = null;

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await new Promise((resolve) => setTimeout(resolve));
}

function mountForm(entry: ShelfEntry | null = null): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp({ setup: () => () => h(MobileShelfForm, { entry }) });
  app.mount(host);
  mounted = { app, host };
  return host;
}

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function button(host: HTMLElement, text: string): HTMLButtonElement {
  const found = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
  if (!found) {
    throw new Error(`no button ${text}`);
  }
  return found;
}

function selectMode(host: HTMLElement, label: string): void {
  const found = [...host.querySelectorAll<HTMLElement>('.shelf-source-tile, .shelf-source-shortcut')].find(
    (tile) => tile.querySelector('strong')?.textContent?.trim() === label
  );
  if (!found) {
    throw new Error(`no mode ${label}`);
  }
  found.click();
}

async function openDavForm(host: HTMLElement): Promise<{ url: HTMLInputElement; secret: HTMLInputElement }> {
  selectMode(host, 'Another device');
  await flush();
  type(host.querySelector('input[type="text"]') as HTMLInputElement, 'Living room');
  const url = host.querySelector('input[type="url"]') as HTMLInputElement;
  const secret = host.querySelector('input[type="password"]') as HTMLInputElement;
  type(url, 'http://192.168.1.20:20001/dav/a/');
  type(secret, 'tok');
  await flush();
  return { url, secret };
}

beforeEach(() => {
  setLocale('en');
  mocks.checkSource.mockReset();
  mocks.upsertShelfEntry.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  mounted?.app.unmount();
  mounted?.host.remove();
  mounted = null;
});

describe('MobileShelfForm dav entries', () => {
  it('fills the URL from a nearby share and asks for the shelf ID', async () => {
    const host = mountForm();
    selectMode(host, 'Another device');
    await flush();
    mocks.nearby?.({ shares: [{ name: 'PlainShelf (desk)', host: '192.168.1.20', port: 20001, path: '/dav/' }], failed: false });
    await flush();

    button(host, 'PlainShelf (desk)192.168.1.20:20001').click();
    await flush();

    const url = host.querySelector('input[type="url"]') as HTMLInputElement;
    expect(url.value).toBe('http://192.168.1.20:20001/dav/');
    expect(document.activeElement).toBe(url);
    expect(host.textContent).toContain('Add the shelf ID');
    type(url, 'http://192.168.1.20:20001/dav/a/');
    await flush();
    expect(host.textContent).not.toContain('Add the shelf ID');
  });

  it('checks the values on save and saves them when the shelf answers', async () => {
    mocks.checkSource.mockResolvedValue({ books: 2 });
    const host = mountForm();
    await openDavForm(host);

    button(host, 'Add shelf').click();
    await flush();

    expect(mocks.checkSource).toHaveBeenCalledWith({
      source: 'plainshelf',
      url: 'http://192.168.1.20:20001/dav/a/',
      username: '',
      secret: 'tok'
    });
    expect(mocks.upsertShelfEntry).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'dav', davUrl: 'http://192.168.1.20:20001/dav/a/' }),
      'tok'
    );
  });

  it('saves nothing when the check on save fails', async () => {
    mocks.checkSource.mockResolvedValue({ code: 'SOURCE_UNAUTHORIZED', books: 0 });
    const host = mountForm();
    await openDavForm(host);

    button(host, 'Add shelf').click();
    await flush();

    expect(mocks.upsertShelfEntry).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Wrong token');
  });

  it('says a refused token apart from no connection', async () => {
    mocks.checkSource.mockResolvedValueOnce({ code: 'SOURCE_UNAUTHORIZED', books: 0 });
    const host = mountForm();
    await openDavForm(host);
    button(host, 'Add shelf').click();
    await flush();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Wrong token');

    mocks.checkSource.mockResolvedValueOnce({ code: 'SOURCE_UNAVAILABLE', books: 0 });
    button(host, 'Add shelf').click();
    await flush();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Cannot connect');
  });
});

describe('loading the shelves of a server', () => {
  it('asks that server with the typed token, leaving the active client alone', async () => {
    mocks.listServerShelves.mockReset().mockResolvedValue([{ id: 'main', name: 'Main', readOnly: false }]);
    const host = mountForm();
    await flush();
    selectMode(host, 'PlainShelf server');
    await flush();

    type(host.querySelector('input[type="url"]') as HTMLInputElement, 'http://192.168.1.10:20000');
    type(host.querySelector('input[type="password"]') as HTMLInputElement, 'probe');
    await flush();
    button(host, 'Load library').click();
    await flush();

    expect(mocks.listServerShelves).toHaveBeenCalledWith({ apiBase: 'http://192.168.1.10:20000', token: 'probe' });
  });

  async function openServerForm(url: string): Promise<{ host: HTMLElement; url: HTMLInputElement; token: HTMLInputElement }> {
    const host = mountForm();
    selectMode(host, 'PlainShelf server');
    await flush();
    const field = host.querySelector('input[type="url"]') as HTMLInputElement;
    type(field, url);
    await flush();
    return { host, url: field, token: host.querySelector('input[type="password"]') as HTMLInputElement };
  }

  it('adds http:// to an address typed without it', async () => {
    mocks.listServerShelves.mockReset().mockResolvedValue([{ id: 'main', name: 'Main' }]);
    const { host, url } = await openServerForm(' 192.168.1.10:20000 ');
    button(host, 'Load library').click();
    await flush();

    expect(mocks.listServerShelves).toHaveBeenCalledWith({ apiBase: 'http://192.168.1.10:20000', token: '' });
    expect(url.value).toBe('http://192.168.1.10:20000');
  });

  it.each(['ftp://192.168.1.10', 'http://'])('asks for a server URL instead of trying %s', async (address) => {
    mocks.listServerShelves.mockReset();
    const { host } = await openServerForm(address);
    button(host, 'Load library').click();
    await flush();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain('not a server URL');
    expect(mocks.listServerShelves).not.toHaveBeenCalled();
  });

  it.each([
    [new TypeError('Failed to fetch'), 'Cannot reach the server'],
    [new ApiError('Request timed out', { isTimeout: true }), 'Cannot reach the server'],
    [new ApiError('404 page not found', { status: 404 }), 'No PlainShelf server answered'],
    [new ApiError('Invalid JSON response from server.', { status: 200 }), 'No PlainShelf server answered'],
    [new ApiError('unauthorized', { status: 401 }), 'refused the access token'],
    [new ApiError('misdirected request', { status: 421 }), 'does not accept this host name'],
    [new ApiError('HTTP 500', { status: 500 }), 'reported an error']
  ])('explains %s', async (failure, shown) => {
    mocks.listServerShelves.mockReset().mockRejectedValue(failure);
    const { host } = await openServerForm('http://192.168.1.10:20000');
    button(host, 'Load library').click();
    await flush();

    const alert = host.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain(shown);
    expect(alert).not.toContain(failure.message);
  });

  const savedEntry: ShelfEntry = {
    id: 'saved', type: 'server', name: 'Mine', serverUrl: 'http://192.168.1.10:20000', shelfId: 'main'
  };

  it.each(['url', 'password'])('needs the shelves loaded again after the %s field changes', async (field) => {
    mocks.listServerShelves.mockReset().mockResolvedValue([{ id: 'main', name: 'Main' }]);
    const host = mountForm(savedEntry);
    await flush();
    expect(button(host, 'Save').disabled).toBe(false);

    type(host.querySelector(`input[type="${field}"]`) as HTMLInputElement, 'http://192.168.1.11:20000');
    await flush();
    expect(button(host, 'Save').disabled).toBe(true);

    button(host, 'Load library').click();
    await flush();
    expect(button(host, 'Save').disabled).toBe(false);
  });

  it('drops the shelves of an address edited while they load', async () => {
    let answer: (shelves: unknown[]) => void = () => undefined;
    mocks.listServerShelves.mockReset().mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const host = mountForm(savedEntry);
    await flush();

    type(host.querySelector('input[type="url"]') as HTMLInputElement, 'http://192.168.1.11:20000');
    answer([{ id: 'main', name: 'Main' }]);
    await flush();

    expect(button(host, 'Save').disabled).toBe(true);
    expect(button(host, 'Load library').disabled).toBe(false);
  });

  it('says in the token field what the hint below it says', async () => {
    const { token } = await openServerForm('');
    expect(token.placeholder).toContain('protect_read');
    expect(token.closest('label')?.textContent).toContain('protect_read');
  });
});

describe('the QR mode', () => {
  it('shows only the scanner, without the manual form', async () => {
    const host = mountForm();
    await flush();

    selectMode(host, 'Scan or paste a LAN share to add them all');
    await flush();

    expect(host.querySelector('form')).toBeNull();
    expect(button(host, 'Scan a LAN share QR code')).toBeTruthy();
  });
});

describe('choosing a source', () => {
  it('starts on the picker, grouped by where the shelf lives', async () => {
    const host = mountForm();
    await flush();

    expect(host.querySelector('form')).toBeNull();
    const groups = [...host.querySelectorAll('.shelf-source-group-label')].map((label) => label.textContent?.trim());
    expect(groups).toEqual(['On this device', 'Read from elsewhere (read-only)']);
    const tiles = [...host.querySelectorAll('.shelf-source-tile strong')].map((label) => label.textContent?.trim());
    expect(tiles).toEqual(['Local shelf', 'Another device', 'PlainShelf server', 'pCloud']);
  });

  it('goes back to the picker from the chosen source', async () => {
    const host = mountForm();
    await flush();
    selectMode(host, 'pCloud');
    await flush();

    button(host, 'Change').click();
    await flush();

    expect(host.querySelector('.shelf-source-tile')).not.toBeNull();
  });
});

describe('MobileShelfForm name field', () => {
  function nameLabel(host: HTMLElement): string {
    return host.querySelector('.mobile-shelf-form-label')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('requires a name for a local shelf', async () => {
    const host = mountForm();
    selectMode(host, 'Local shelf');
    await flush();

    expect(nameLabel(host)).toBe('Name');
    expect(button(host, 'Add shelf').disabled).toBe(true);

    type(host.querySelector('input[type="text"]') as HTMLInputElement, 'Novels');
    await flush();
    expect(button(host, 'Add shelf').disabled).toBe(false);
  });

  it('keeps the name optional for a server shelf', async () => {
    const host = mountForm();
    selectMode(host, 'PlainShelf server');
    await flush();

    expect(nameLabel(host)).toBe('Name (optional)');
  });

  async function saveServerShelf(typedName: string, serverName = 'Novels'): Promise<ShelfEntry> {
    mocks.listServerShelves.mockReset().mockResolvedValue([{ id: 'main', name: serverName }]);
    const host = mountForm();
    selectMode(host, 'PlainShelf server');
    await flush();
    type(host.querySelector('input[type="text"]') as HTMLInputElement, typedName);
    type(host.querySelector('input[type="url"]') as HTMLInputElement, 'http://192.168.1.10:20000');
    await flush();
    button(host, 'Load library').click();
    await flush();
    host.querySelector('.mobile-shelf-form-shelf-select')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await flush();
    document.querySelector('[role="option"]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await flush();
    button(host, 'Add shelf').click();
    await flush();
    return mocks.upsertShelfEntry.mock.calls[0][0] as ShelfEntry;
  }

  it('saves the name the server gives when none is typed', async () => {
    expect(await saveServerShelf('  ')).toMatchObject({ name: 'Novels', shelfId: 'main' });
  });

  it('keeps a typed name over the one the server gives', async () => {
    expect(await saveServerShelf('Living room')).toMatchObject({ name: 'Living room' });
  });

  it('leaves the name empty when the server gives none', async () => {
    expect(await saveServerShelf('', '')).toMatchObject({ name: '' });
  });

  it('does not rename a saved shelf without a name', async () => {
    mocks.listServerShelves.mockReset().mockResolvedValue([{ id: 'main', name: 'Novels' }]);
    const host = mountForm({
      id: 'saved', type: 'server', name: '', serverUrl: 'http://192.168.1.10:20000', shelfId: 'main'
    });
    await flush();
    button(host, 'Save').click();
    await flush();
    expect(mocks.upsertShelfEntry.mock.calls[0][0]).toMatchObject({ name: '', shelfId: 'main' });
  });
});
