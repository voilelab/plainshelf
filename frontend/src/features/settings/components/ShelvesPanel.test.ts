// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, watch } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ desktop: false, mobile: false, demo: undefined as unknown }));

vi.mock('@/providers', () => ({
  isWailsRuntime: () => state.desktop,
  isMobileRuntime: () => state.mobile
}));

vi.mock('@/composables/useWriteAccess', async () => {
  const { ref: r } = await import('vue');
  return { useWriteAccess: () => ({ serverSettingsEditable: r(true) }) };
});

const shelvesApi = vi.hoisted(() => ({ exportShelfBookCache: vi.fn() }));
vi.mock('@/api/shelves', () => shelvesApi);

const ignoredDirs = vi.hoisted(() => ({ notices: [] as string[] }));
vi.mock('@/features/settings/components/IgnoredDirsPanel.vue', () => ({
  default: defineComponent({
    emits: ['notices'],
    setup(_props, { emit }) {
      emit('notices', ignoredDirs.notices);
      return () => h('div', { 'data-testid': 'ignored-dirs-panel' });
    }
  })
}));

const accessApi = vi.hoisted(() => ({ getServerAccess: vi.fn() }));
vi.mock('@/api/serverAccess', () => accessApi);

vi.mock('@/components/ConfirmModal.vue', () => ({
  default: defineComponent({
    props: {
      open: { type: Boolean, default: false },
      cancelText: { type: String, default: undefined },
      initialFocus: { type: String, default: undefined }
    },
    setup: (props, { slots }) => {
      const root = ref<HTMLElement | null>(null);
      watch(
        () => props.open,
        async (open) => {
          if (!open || !props.initialFocus) return;
          await nextTick();
          root.value?.querySelector<HTMLElement>(props.initialFocus)?.focus();
        },
        { immediate: true }
      );
      return () =>
        h('div', { class: 'modal-stub', 'data-cancel-text': props.cancelText, ref: root }, props.open ? slots.default?.() : undefined);
    }
  })
}));
vi.mock('@/components/DeleteModal.vue', () => ({
  default: defineComponent({
    props: { description: { type: String, default: '' } },
    setup: (props, { slots }) => () => h('div', { class: 'modal-stub' }, [props.description, slots.default?.()])
  })
}));

const nav = vi.hoisted(() => ({ route: { query: {} as Record<string, unknown> }, replace: vi.fn() }));
vi.mock('vue-router', () => ({ useRoute: () => nav.route, useRouter: () => ({ replace: nav.replace }) }));

const mgmt = vi.hoisted(() => ({ value: null as Record<string, unknown> | null }));
vi.mock('@/features/settings/composables/useShelfManagement', () => ({
  useShelfManagement: () => mgmt.value
}));

import ShelvesPanel from './ShelvesPanel.vue';
import { setLocale } from '@/i18n';

function buildManagement(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    qrText: ref(''),
    qrShelves: ref([]),
    qrResults: ref([]),
    previewQR: vi.fn(),
    qrStatus: (status: string) => status,
    shelves: ref([{ id: 'my-books', name: 'My Books' }]),
    retryShelf: vi.fn(),
    retryingShelfIDs: ref(new Set<string>()),
    shelvesLoading: ref(false),
    shelvesError: ref(''),
    ensureShelvesLoaded: vi.fn(),
    reloadReconnected: vi.fn(),
    shelfOpError: ref(''),
    removingShelfIDs: ref(new Set<string>()),
    pendingRemoveShelf: ref(null),
    shelfRemoveModalError: ref(''),
    requestRemoveShelf: vi.fn(),
    cancelRemoveShelf: vi.fn(),
    confirmRemoveShelf: vi.fn(),
    showAddShelfModal: ref(false),
    newShelfName: ref(''),
    newShelfLocationMode: ref('new'),
    addShelfStep: ref('form'),
    pickShelfLocation: vi.fn(),
    backToShelfLocations: vi.fn(),
    remoteCheck: { status: ref('idle'), books: ref(0), error: ref('') },
    newShelfDirectory: ref(''),
    newShelfDirectoryError: ref(''),
    newShelfReadOnly: ref(false),
    newShelfIDPreview: ref(''),
    newShelfEffectiveDirectory: ref(''),
    addingShelf: ref(false),
    addShelfError: ref(''),
    canSubmitAddShelf: ref(false),
    openAddShelfModal: vi.fn(),
    closeAddShelfModal: vi.fn(),
    onBrowseShelfDirectory: vi.fn(),
    onSubmitAddShelf: vi.fn(),
    openShelfFolder: vi.fn(),
    pendingModifyShelf: ref(null),
    showModifyShelfModal: ref(false),
    modifyShelfName: ref(''),
    modifyShelfScanInterval: ref(''),
    modifyShelfBookCheckInterval: ref(''),
    modifyShelfReadOnly: ref(false),
    modifyShelfPath: ref(''),
    modifyingShelf: ref(false),
    modifyShelfError: ref(''),
    canSubmitModifyShelf: ref(false),
    requestModifyShelf: vi.fn(),
    closeModifyShelfModal: vi.fn(),
    onSubmitModifyShelf: vi.fn(),
    ...overrides
  };
}

function hasButton(host: HTMLElement, label: string): boolean {
  return Array.from(host.querySelectorAll('button')).some((b) => b.textContent?.trim() === label);
}

const hosts: HTMLElement[] = [];

function mount() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  hosts.push(host);
  const app = createApp(ShelvesPanel);
  app.component(
    'RouterLink',
    defineComponent({
      props: { to: { type: [String, Object], default: '' } },
      setup: (_p, { slots }) => () => h('a', {}, slots.default?.())
    })
  );
  app.mount(host);
  return { host, app };
}

beforeEach(() => {
  setLocale('en');
  state.desktop = false;
  state.mobile = false;
  state.demo = undefined;
  ignoredDirs.notices = [];
  nav.route = { query: {} };
  mgmt.value = buildManagement();
  accessApi.getServerAccess.mockResolvedValue(loopbackAccess());
});

function loopbackAccess(overrides: Record<string, unknown> = {}) {
  return {
    conf_path: '/etc/plainshelf/config.yaml',
    listen_addr: '127.0.0.1:20000',
    loopback_only: true,
    security_mode: 'local_token',
    protect_read: false,
    allowed_origins: ['http://127.0.0.1:20000', 'http://localhost:20000'],
    lan_addresses: ['192.168.1.50'],
    ...overrides
  };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) await Promise.resolve();
  await nextTick();
}

afterEach(() => {
  vi.clearAllMocks();
  hosts.splice(0).forEach((host) => host.remove());
});

describe('ShelvesPanel', () => {
  it('shows shelf-management controls on the desktop shell', () => {
    state.desktop = true;
    const { host, app } = mount();

    const actionCell = host.querySelector('.shelf-action-cell');
    expect(actionCell).not.toBeNull();
    expect(actionCell?.textContent).toContain('Open folder');
    expect(hasButton(host, 'Add a shelf')).toBe(true);
    expect(host.querySelector('[data-testid="shelves-server-managed"]')).toBeNull();

    app.unmount();
  });

  it('hides the desktop controls and explains server management on the web build', () => {
    state.desktop = false;
    const { host, app } = mount();

    expect(host.querySelector('.shelf-action-cell')).toBeNull();
    expect(hasButton(host, 'Add a shelf')).toBe(false);
    const hint = host.querySelector('[data-testid="shelves-server-managed"]');
    expect(hint?.textContent).toContain("edit the server's config file, then restart the server");
    expect(hint?.querySelector('a')?.href).toContain('docs/configuring-local-shelf.md');

    app.unmount();
  });

  it('shows the server access state and the three LAN settings on a loopback server', async () => {
    const { host, app } = mount();
    await settle();

    const section = host.querySelector('[data-testid="server-access"]');
    expect(section?.textContent).toContain('/etc/plainshelf/config.yaml');
    expect(section?.textContent).toContain('127.0.0.1:20000');
    expect(host.querySelector('[data-testid="server-access-reach"]')?.textContent).toContain(
      'Only this computer'
    );
    expect(section?.textContent).toContain('local_token');
    expect(section?.textContent).toContain('protect_read');
    expect(section?.textContent).toContain('http://localhost:20000');
    expect(host.querySelector('[data-testid="server-access-snippet"]')?.textContent).toBe(
      [
        'server_conf:',
        '  addr: 0.0.0.0:20000',
        'app_conf:',
        '  security:',
        '    mode: local_token',
        '    allowed_origins:',
        '      - http://127.0.0.1:20000',
        '      - http://localhost:20000',
        `      - ${window.location.origin}`,
        '      - http://192.168.1.50:20000'
      ].join('\n')
    );
    expect(section?.textContent).toContain('Restart the server');

    app.unmount();
  });

  it('drops the LAN instructions once the server listens beyond loopback', async () => {
    accessApi.getServerAccess.mockResolvedValue(
      loopbackAccess({ listen_addr: '0.0.0.0:20000', loopback_only: false })
    );
    const { host, app } = mount();
    await settle();

    expect(host.querySelector('[data-testid="server-access-reach"]')?.textContent).toContain(
      'Other devices on the network'
    );
    expect(host.querySelector('[data-testid="server-access-open"]')).toBeNull();

    app.unmount();
  });

  it('fills a placeholder when the server reports no LAN address', async () => {
    accessApi.getServerAccess.mockResolvedValue(loopbackAccess({ lan_addresses: [] }));
    const { host, app } = mount();
    await settle();

    expect(host.querySelector('[data-testid="server-access-snippet"]')?.textContent).toContain(
      '- http://<LAN-IP>:20000'
    );
    expect(host.textContent).toContain('found no local network address');

    app.unmount();
  });

  it('leaves the server access section out of the desktop shell', async () => {
    state.desktop = true;
    const { host, app } = mount();
    await settle();

    expect(host.querySelector('[data-testid="server-access"]')).toBeNull();
    expect(accessApi.getServerAccess).not.toHaveBeenCalled();

    app.unmount();
  });

  it('previews the shelf ID in the add-shelf form', () => {
    state.desktop = true;
    mgmt.value = buildManagement({
      showAddShelfModal: ref(true),
      newShelfName: ref('小說'),
      newShelfIDPreview: ref('shelf')
    });
    const { host, app } = mount();

    const preview = host.querySelector('.shelf-id-preview');
    expect(preview).not.toBeNull();
    expect(preview?.textContent).toContain('shelf');

    app.unmount();
  });

  it('asks only for a name on the new-folder branch, and names the folder it will create', () => {
    state.desktop = true;
    mgmt.value = buildManagement({
      showAddShelfModal: ref(true),
      newShelfName: ref('Novels'),
      newShelfIDPreview: ref('novels'),
      newShelfEffectiveDirectory: ref('/config/PlainShelf/shelves/novels')
    });
    const { host, app } = mount();

    expect(host.querySelector('[data-testid="shelf-default-path"]')?.textContent).toContain(
      '/config/PlainShelf/shelves/novels'
    );
    expect(host.querySelector('.shelf-id-preview')?.textContent).toContain('novels');
    expect(host.querySelector('[data-testid="shelf-directory-input"]')).toBeNull();
    expect(host.querySelector('[data-testid="shelf-read-only"]')).toBeNull();
    expect(host.querySelector('[data-testid="scan-interval-mode"]')).toBeNull();
    expect(host.querySelector('details.shelf-advanced')).toBeNull();

    app.unmount();
  });

  it('reveals the path box and the read-only toggle on the existing-folder branch', () => {
    state.desktop = true;
    mgmt.value = buildManagement({
      showAddShelfModal: ref(true),
      newShelfLocationMode: ref('existing'),
      newShelfName: ref('Archive'),
      newShelfIDPreview: ref('archive'),
      newShelfEffectiveDirectory: ref('books/archive'),
      newShelfDirectoryError: ref('Enter a full path, starting from the root of the drive.')
    });
    const { host, app } = mount();

    expect(host.querySelector('[data-testid="shelf-directory-input"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="shelf-read-only"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="shelf-directory-error"]')?.textContent).toContain(
      'full path'
    );
    expect(host.querySelector('[data-testid="shelf-default-path"]')).toBeNull();
    expect(host.querySelector('.shelf-id-preview')?.textContent).toContain('archive');

    app.unmount();
  });

  it('picks a source from the tiles before showing its fields', async () => {
    state.desktop = true;
    const pickShelfLocation = vi.fn();
    mgmt.value = buildManagement({
      showAddShelfModal: ref(true),
      addShelfStep: ref('pick'),
      pickShelfLocation
    });
    const { host, app } = mount();

    expect(host.querySelector('[data-testid="shelf-name-input"]')).toBeNull();
    host.querySelector<HTMLElement>('[data-testid="shelf-location-existing"]')!.click();
    await Promise.resolve();
    expect(pickShelfLocation).toHaveBeenCalledWith('existing');

    app.unmount();
  });

  it('shows the picked source with a way back to the picker', async () => {
    state.desktop = true;
    const backToShelfLocations = vi.fn();
    mgmt.value = buildManagement({
      showAddShelfModal: ref(true),
      newShelfLocationMode: ref('existing'),
      backToShelfLocations
    });
    const { host, app } = mount();

    expect(host.querySelector('.shelf-source-chosen')?.textContent).toContain('Existing folder');
    Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Change')!.click();
    expect(backToShelfLocations).toHaveBeenCalled();

    app.unmount();
  });

  it('loads a stored interval into the modify-shelf controls', () => {
    state.desktop = true;
    mgmt.value = buildManagement({
      showModifyShelfModal: ref(true),
      pendingModifyShelf: ref({ id: 'my-books', name: 'My Books' }),
      modifyShelfScanInterval: ref('1h30m')
    });
    const { host, app } = mount();

    expect(host.querySelector<HTMLSelectElement>('[data-testid="scan-interval-mode"]')?.value).toBe(
      'interval'
    );
    expect(host.querySelector<HTMLInputElement>('[data-testid="scan-interval-amount"]')?.value).toBe(
      '90'
    );
    expect(host.querySelector<HTMLSelectElement>('[data-testid="scan-interval-unit"]')?.value).toBe(
      'm'
    );

    app.unmount();
  });

  it('edits book_check_interval inside a collapsed advanced section of the modify-shelf form', async () => {
    state.desktop = true;
    const modifyShelfBookCheckInterval = ref('');
    mgmt.value = buildManagement({
      showModifyShelfModal: ref(true),
      pendingModifyShelf: ref({ id: 'my-books', name: 'My Books' }),
      modifyShelfBookCheckInterval
    });
    const { host, app } = mount();

    const advanced = host.querySelector('details.shelf-advanced');
    expect(advanced).not.toBeNull();
    const mode = advanced!.querySelector<HTMLSelectElement>(
      '[data-testid="book-check-interval-mode"]'
    );
    expect(mode).not.toBeNull();

    mode!.value = 'always';
    mode!.dispatchEvent(new Event('change'));
    await Promise.resolve();
    expect(modifyShelfBookCheckInterval.value).toBe('0s');

    app.unmount();
  });

  it('offers the read-only toggle when creating a shelf, with its knock-on effects spelled out', async () => {
    state.desktop = true;
    const newShelfReadOnly = ref(false);
    mgmt.value = buildManagement({
      showAddShelfModal: ref(true),
      newShelfLocationMode: ref('existing'),
      newShelfReadOnly
    });
    const { host, app } = mount();

    const toggle = host.querySelector<HTMLInputElement>('[data-testid="shelf-read-only"]');
    expect(toggle).not.toBeNull();
    expect(host.textContent).toContain('File locking is turned off');
    expect(host.textContent).toContain('exported book cache is not written');
    expect(host.textContent).toContain('The directory is never created');

    toggle!.checked = true;
    toggle!.dispatchEvent(new Event('change'));
    await Promise.resolve();
    expect(newShelfReadOnly.value).toBe(true);

    app.unmount();
  });

  it('shows the read-only toggle as on and operable for an already read-only shelf', async () => {
    state.desktop = true;
    const modifyShelfReadOnly = ref(true);
    mgmt.value = buildManagement({
      showModifyShelfModal: ref(true),
      pendingModifyShelf: ref({ id: 'archive', name: 'Archive' }),
      modifyShelfReadOnly
    });
    const { host, app } = mount();

    const toggle = host.querySelector<HTMLInputElement>('[data-testid="shelf-read-only"]');
    expect(toggle).not.toBeNull();
    expect(toggle!.checked).toBe(true);
    expect(toggle!.disabled).toBe(false);

    toggle!.checked = false;
    toggle!.dispatchEvent(new Event('change'));
    await Promise.resolve();
    expect(modifyShelfReadOnly.value).toBe(false);

    app.unmount();
  });

  it('opens the create-shelf dialog with focus on the first source', async () => {
    state.desktop = true;
    mgmt.value = buildManagement({ showAddShelfModal: ref(true), addShelfStep: ref('pick') });
    const { host, app } = mount();
    await nextTick();
    await nextTick();

    expect(document.activeElement).toBe(host.querySelector('[data-testid="shelf-location-new"]'));

    app.unmount();
  });

  it('moves the caret to the name field once a source is picked', async () => {
    state.desktop = true;
    const addShelfStep = ref('pick');
    mgmt.value = buildManagement({ showAddShelfModal: ref(true), addShelfStep });
    const { host, app } = mount();
    await nextTick();

    addShelfStep.value = 'form';
    await nextTick();
    await nextTick();

    expect(document.activeElement).toBe(host.querySelector('[data-testid="shelf-name-input"]'));

    app.unmount();
  });

  it('labels every field of the create-shelf form', () => {
    state.desktop = true;
    mgmt.value = buildManagement({
      showAddShelfModal: ref(true),
      newShelfLocationMode: ref('existing')
    });
    const { host, app } = mount();

    for (const testid of ['shelf-name-input', 'shelf-directory-input']) {
      const input = host.querySelector<HTMLInputElement>(`[data-testid="${testid}"]`)!;
      expect(input.id).not.toBe('');
      const label = host.querySelector(`label[for="${input.id}"]`);
      expect(label?.textContent?.trim()).toBeTruthy();
    }

    app.unmount();
  });

  it('promotes creating a shelf to the primary action while no shelf exists', () => {
    state.desktop = true;
    mgmt.value = buildManagement({ shelves: ref([]) });
    const { host, app } = mount();

    const primary = host.querySelector<HTMLButtonElement>('.shelf-empty-add');
    expect(primary).not.toBeNull();
    expect(primary!.textContent?.trim()).toBe('Add a shelf');
    expect(primary!.classList.contains('primary')).toBe(true);
    expect(
      Array.from(host.querySelectorAll('.shelf-add-toggle')).some(
        (b) => b.textContent?.trim() === 'Add a shelf'
      )
    ).toBe(false);

    app.unmount();
  });

  it('keeps the secondary toggle under the table once a shelf exists', () => {
    state.desktop = true;
    const { host, app } = mount();

    expect(host.querySelector('.shelf-empty-add')).toBeNull();
    expect(
      Array.from(host.querySelectorAll('.shelf-add-toggle')).some(
        (b) => b.textContent?.trim() === 'Add a shelf'
      )
    ).toBe(true);

    app.unmount();
  });

  it('reveals a shelf folder when its Open folder button is clicked', () => {
    state.desktop = true;
    const openShelfFolder = vi.fn();
    mgmt.value = buildManagement({ openShelfFolder });
    const { host, app } = mount();

    const button = Array.from(host.querySelectorAll<HTMLButtonElement>('.shelf-action-cell button')).find(
      (b) => b.textContent?.includes('Open folder')
    );
    button?.click();
    expect(openShelfFolder).toHaveBeenCalledWith('my-books');

    app.unmount();
  });

  it('rewrites the book cache only for the writable shelves', async () => {
    shelvesApi.exportShelfBookCache.mockReset().mockResolvedValue(0);
    mgmt.value = buildManagement({
      shelves: ref([
        { id: 'my-books', name: 'My Books', readOnly: false },
        { id: 'archive', name: 'Archive', readOnly: true },
        { id: 'drafts', name: 'Drafts', readOnly: false }
      ])
    });
    const { host, app } = mount();

    const exportButton = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Update now'
    );
    exportButton?.click();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(shelvesApi.exportShelfBookCache.mock.calls.map(([id]) => id)).toEqual([
      'my-books',
      'drafts'
    ]);

    app.unmount();
  });
});

describe('ShelvesPanel advanced section', () => {
  const advanced = (host: HTMLElement) =>
    host.querySelector<HTMLDetailsElement>('[data-testid="shelves-advanced"] details')!;
  const notices = (host: HTMLElement) => host.querySelector('[data-testid="shelves-advanced-notices"]');

  async function toggle(host: HTMLElement): Promise<void> {
    advanced(host).querySelector('summary')!.click();
    await new Promise((done) => setTimeout(done, 0));
    await nextTick();
  }

  it.each([
    ['desktop', true],
    ['web', false]
  ])('starts collapsed around the cache and skipped directories on %s', async (_name, desktop) => {
    state.desktop = desktop;
    const { host, app } = mount();

    const details = advanced(host);
    expect(details.open).toBe(false);
    expect(hasButton(details, 'Update now')).toBe(true);
    expect(details.querySelector('[data-testid="ignored-dirs-panel"]')).not.toBeNull();
    expect(details.querySelector('.shelves-table')).toBeNull();
    expect(details.querySelector('[data-testid="server-access"]')).toBeNull();
    expect(notices(host)).toBeNull();

    await toggle(host);
    expect(details.open).toBe(true);

    app.unmount();
  });

  it('shows skipped-directory problems while collapsed', async () => {
    ignoredDirs.notices = ['This list leaves out @eaDir'];
    const { host, app } = mount();
    await nextTick();

    expect(advanced(host).open).toBe(false);
    expect(notices(host)?.textContent).toContain('This list leaves out @eaDir');
    expect(advanced(host).contains(notices(host))).toBe(false);

    await toggle(host);
    expect(notices(host)).toBeNull();
    await toggle(host);
    expect(notices(host)).not.toBeNull();

    app.unmount();
  });

  it('leaves the server hint and skipped directories out on Android', () => {
    state.mobile = true;
    const { host, app } = mount();

    expect(host.querySelector('[data-testid="shelves-server-managed"]')).toBeNull();
    expect(host.querySelector('[data-testid="ignored-dirs-panel"]')).toBeNull();

    app.unmount();
  });
});

vi.mock('@/providers/platformCapabilities', () => ({
  getPlatformCapabilities: () =>
    state.demo ??
    (state.desktop
      ? { shelves: { previewLANShareQR: vi.fn() }, openShelfFolder: vi.fn() }
      : { shelves: undefined })
}));

it('shows source and safe failure state with retry and remove, without local-only actions', async () => {
  state.desktop = true;
  const retryShelf = vi.fn();
  mgmt.value = buildManagement({
    shelves: ref([
      { id: 'local', name: 'Local' },
      {
        id: 'remote',
        name: 'Remote',
        source: 'webdav',
        url: 'https://example.test/shelf',
        open_error: 'safe'
      },
      {
        id: 'ready',
        name: 'Ready',
        source: 'plainshelf',
        url: 'https://example.test/dav'
      }
    ]),
    retryShelf
  });
  const { host, app } = mount();
  const rows = host.querySelectorAll('tbody tr');
  expect(rows[0]?.textContent).toContain('Open folder');
  expect(rows[1]?.textContent).toContain('webdav');
  expect(rows[1]?.textContent).toContain('https://example.test/shelf');
  expect(rows[1]?.textContent).toContain('Could not open this virtual shelf');
  expect(rows[1]?.textContent).not.toContain('Open folder');
  expect(rows[1]?.textContent).not.toContain('Modify');
  expect(rows[1]?.textContent).toContain('Delete');
  rows[1]?.querySelector<HTMLButtonElement>('button')?.click();
  expect(retryShelf).toHaveBeenCalledWith('remote');
  expect(rows[2]?.textContent).not.toContain('Open folder');
  expect(rows[2]?.textContent).toContain('Modify');
  app.unmount();
});

it.each([
  ['a local shelf', { id: 'local', name: 'Local' }, false],
  ['a remote shelf', { id: 'remote', name: 'Remote', source: 'plainshelf' }, true]
])('removing %s says what happens to its downloads', (_name, shelf, warns) => {
  state.desktop = true;
  mgmt.value = buildManagement({ pendingRemoveShelf: ref(shelf) });
  const { host, app } = mount();
  expect(host.textContent?.includes('downloaded from it to this device are deleted')).toBe(warns);
  app.unmount();
});

it('shows why a local desktop shelf is closed, with retry and remove', () => {
  state.desktop = true;
  const retryShelf = vi.fn();
  const requestRemoveShelf = vi.fn();
  mgmt.value = buildManagement({
    shelves: ref([
      { id: 'usb', name: 'USB', source: '', open_error: 'mkdir /mnt/usb: permission denied' }
    ]),
    retryShelf,
    requestRemoveShelf
  });
  const { host, app } = mount();
  const row = host.querySelector('tbody tr')!;
  expect(row.textContent).toContain('Could not open this shelf: mkdir /mnt/usb: permission denied');
  expect(row.textContent).not.toContain('needs your permission');
  expect(row.textContent).not.toContain('Modify');
  const click = (label: string) =>
    Array.from(row.querySelectorAll('button')).find((b) => b.textContent?.trim() === label)?.click();
  click('Retry');
  click('Delete');
  expect(retryShelf).toHaveBeenCalledWith('usb');
  expect(requestRemoveShelf).toHaveBeenCalledWith(expect.objectContaining({ id: 'usb' }));
  expect(hasButton(host, 'Add a shelf')).toBe(true);
  app.unmount();
});

it('exports the book cache of open shelves only', async () => {
  state.desktop = true;
  shelvesApi.exportShelfBookCache.mockResolvedValue(undefined);
  mgmt.value = buildManagement({
    shelves: ref([
      { id: 'usb', name: 'USB', source: '', open_error: 'gone' },
      { id: 'local', name: 'Local', source: '', open_error: '' }
    ])
  });
  const { host, app } = mount();
  Array.from(host.querySelectorAll('button'))
    .find((b) => b.textContent?.trim() === 'Update now')
    ?.click();
  await settle();
  expect(shelvesApi.exportShelfBookCache.mock.calls).toEqual([['local']]);
  app.unmount();
});

it('hides the read-only toggle while modifying a virtual shelf', () => {
  mgmt.value = buildManagement({
    showModifyShelfModal: ref(true),
    modifyShelfIsVirtual: ref(true)
  });
  const { host, app } = mount();
  expect(host.querySelector('[data-testid="shelf-read-only"]')).toBeNull();
  expect(host.querySelector('button[role="switch"]')).toBeNull();
  app.unmount();
});



it('renders the QR preview and per-source results in the add dialog', async () => {
  state.desktop = true;
  const previewQR = vi.fn();
  mgmt.value = buildManagement({
    showAddShelfModal: ref(true),
    newShelfLocationMode: ref('qr'),
    qrText: ref('pasted JSON'),
    qrShelves: ref([
      { id: 'one', name: 'One', url: 'http://lan/dav/one/' },
      { id: 'old', name: 'Old', url: 'http://lan/dav/old/', exists: true }
    ]),
    qrResults: ref([{ name: 'Two', url: 'http://lan/dav/two/', status: 'SOURCE_UNAVAILABLE' }]),
    previewQR
  });
  const { host } = mount();
  await nextTick();
  expect(host.querySelector('.shelf-source-chosen')?.textContent).toContain('Paste QR content');
  expect(host.querySelector('[data-testid="shelf-qr-json"]')).not.toBeNull();
  expect(host.querySelector('[data-testid="shelf-qr-preview"]')?.textContent).toMatch(
    /One — http:\/\/lan\/dav\/one\/\s*New.*Old — .*Replaces the token/s
  );
  expect(host.querySelector('[data-testid="shelf-qr-results"]')?.textContent).toContain('Two — SOURCE_UNAVAILABLE');
  const preview = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Preview shelves');
  preview!.click();
  expect(previewQR).toHaveBeenCalledOnce();
});

it.each([
  ['nothing imported yet', [], 'Cancel'],
  ['every import failed', ['SOURCE_UNAVAILABLE'], 'Cancel'],
  ['a shelf was added', ['added', 'SOURCE_UNAVAILABLE'], 'Done'],
  ['the shelf was already there', ['exists'], 'Done']
])('names the way out of the import dialog: %s', async (_case, statuses, expected) => {
  state.desktop = true;
  mgmt.value = buildManagement({
    showAddShelfModal: ref(true),
    newShelfLocationMode: ref('qr'),
    qrResults: ref(statuses.map((status) => ({ name: 'Two', url: 'http://lan/dav/two/', status })))
  });
  const { host } = mount();
  await nextTick();

  const dialog = host.querySelector('[data-testid="shelf-qr-json"]')?.closest<HTMLElement>('.modal-stub');
  expect(dialog?.dataset.cancelText).toBe(expected);
});

describe('reconnecting a remote shelf', () => {
  const remote = { id: 'nas', name: 'NAS', source: 'webdav', url: 'http://nas/', credentialRefused: true };
  const reconnectButton = (host: HTMLElement) =>
    [...host.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Reconnect');

  beforeEach(() => {
    state.demo = { shelves: { reconnectShelf: vi.fn() } };
    mgmt.value = buildManagement({ shelves: ref([{ id: 'local', name: 'Local', source: '' }, remote]) });
  });

  it('explains a refused token and offers reconnecting on remote shelves only', async () => {
    const { host } = mount();
    const rows = host.querySelectorAll<HTMLElement>('tbody tr');
    expect(reconnectButton(rows[0])).toHaveLength(0);
    expect(rows[1].textContent).toContain('refused the saved token');
    reconnectButton(rows[1])[0].click();
    await nextTick();
    expect(host.querySelector<HTMLInputElement>('[data-testid="reconnect-url"]')?.value).toBe('http://nas/');
  });

  it('opens from the notice link and drops the request from the address', async () => {
    nav.route = { query: { tab: 'shelves', reconnect: 'nas' } };
    const { host } = mount();
    await nextTick();
    expect(host.querySelector('[data-testid="reconnect-url"]')).not.toBeNull();
    expect(nav.replace).toHaveBeenCalledWith({ query: { tab: 'shelves' } });
  });
});

describe('ShelvesPanel in the browser demo', () => {
  function demo(withFolders: boolean) {
    state.demo = {
      shelves: {
        browserStorage: true,
        previewShelfID: vi.fn(),
        addShelf: vi.fn(),
        checkShelfSource: vi.fn(),
        getShelfDetails: vi.fn(),
        modifyShelf: vi.fn(),
        removeShelf: vi.fn()
      },
      ...(withFolders ? { chooseShelfDirectory: vi.fn() } : {})
    };
  }

  const tiles = (host: HTMLElement) =>
    Array.from(host.querySelectorAll<HTMLElement>('[data-testid^="shelf-location-"]')).map(
      (tile) => tile.dataset.testid
    );

  it('offers this browser and a folder, and nothing remote', () => {
    demo(true);
    mgmt.value = buildManagement({ showAddShelfModal: ref(true), addShelfStep: ref('pick') });
    const { host, app } = mount();

    expect(tiles(host)).toEqual(['shelf-location-new', 'shelf-location-existing']);
    expect(host.textContent).toContain('In this browser');
    expect(host.textContent).toContain('Folder on this computer');

    app.unmount();
  });

  it('leaves out the server hint', () => {
    demo(true);
    const { host, app } = mount();

    expect(host.querySelector('[data-testid="shelves-server-managed"]')).toBeNull();
    expect(hasButton(host, 'Add a shelf')).toBe(true);

    app.unmount();
  });

  it('offers only this browser where folders cannot be picked', () => {
    demo(false);
    mgmt.value = buildManagement({ showAddShelfModal: ref(true), addShelfStep: ref('pick') });
    const { host, app } = mount();

    expect(tiles(host)).toEqual(['shelf-location-new']);

    app.unmount();
  });

  it('shows a picked folder by name in a box that cannot be typed into', () => {
    demo(true);
    mgmt.value = buildManagement({
      showAddShelfModal: ref(true),
      newShelfLocationMode: ref('existing'),
      newShelfDirectory: ref('My Books')
    });
    const { host, app } = mount();

    const input = host.querySelector<HTMLInputElement>('[data-testid="shelf-directory-input"]')!;
    expect(input.readOnly).toBe(true);
    expect(input.value).toBe('My Books');
    expect(input.placeholder).toBe('No folder chosen');

    app.unmount();
  });

  it('offers no actions on a fixed shelf', () => {
    demo(true);
    mgmt.value = buildManagement({
      shelves: ref([
        { id: 'demo', name: 'Demo Shelf', source: '', open_error: '', fixed: true },
        { id: 'novels', name: 'Novels', source: '', open_error: '' }
      ])
    });
    const { host, app } = mount();

    const cells = host.querySelectorAll('.shelf-action-cell');
    expect(cells[0].querySelectorAll('button')).toHaveLength(0);
    expect(Array.from(cells[1].querySelectorAll('button')).map((b) => b.textContent?.trim())).toEqual([
      'Modify',
      'Delete'
    ]);

    app.unmount();
  });

  it('asks again for a folder the browser has not reopened, without an Open folder button', () => {
    demo(true);
    mgmt.value = buildManagement({
      shelves: ref([
        { id: 'demo', name: 'Demo Shelf', source: '', open_error: '' },
        { id: 'mine', name: 'Mine', source: '', open_error: 'permission' }
      ])
    });
    const { host, app } = mount();

    expect(host.textContent).toContain('needs your permission');
    expect(hasButton(host, 'Retry')).toBe(true);
    expect(hasButton(host, 'Open folder')).toBe(false);

    app.unmount();
  });
});
