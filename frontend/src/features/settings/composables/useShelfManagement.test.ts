// @vitest-environment jsdom
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const provider = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('@/providers', () => ({ getBookshelfProvider: () => provider.value }));

import { useShelfManagement } from './useShelfManagement';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { setLocale } from '@/i18n';

beforeEach(() => {
  setLocale('en');
  provider.value = {};
});

afterEach(() => {
  vi.clearAllMocks();
});

function useShelfForm() {
  const management = useShelfManagement();
  management.pickShelfLocation('new');
  return management;
}

describe('useShelfManagement shelf-ID preview', () => {
  it('previews the id the backend would assign as the name changes', async () => {
    provider.value = {
      previewDesktopShelfID: vi.fn((name: string) =>
        Promise.resolve(
          name === '小說'
            ? { id: 'shelf', defaultPath: '/config/PlainShelf/shelves/shelf' }
            : { id: `id-${name}`, defaultPath: `/config/PlainShelf/shelves/id-${name}` }
        )
      )
    };
    const { newShelfName, newShelfIDPreview } = useShelfForm();

    newShelfName.value = '小說';
    await nextTick();
    await vi.waitFor(() => expect(newShelfIDPreview.value).toBe('shelf'));
    expect(provider.value.previewDesktopShelfID).toHaveBeenCalledWith('小說');
  });

  it('clears the preview for an empty name without asking the backend', async () => {
    const previewDesktopShelfID = vi.fn(() =>
      Promise.resolve({ id: 'unexpected', defaultPath: '/unexpected' })
    );
    provider.value = { previewDesktopShelfID };
    const { newShelfName, newShelfIDPreview } = useShelfForm();

    newShelfName.value = '   ';
    await nextTick();
    await Promise.resolve();
    expect(newShelfIDPreview.value).toBe('');
    expect(previewDesktopShelfID).not.toHaveBeenCalled();
  });

  it('leaves the preview empty when the provider cannot preview', async () => {
    provider.value = {};
    const { newShelfName, newShelfIDPreview } = useShelfForm();

    newShelfName.value = 'My Books';
    await nextTick();
    await Promise.resolve();
    expect(newShelfIDPreview.value).toBe('');
  });
});

describe('useShelfManagement default shelf directory', () => {
  function previewing(defaultPath: string) {
    return vi.fn(() => Promise.resolve({ id: 'novels', defaultPath }));
  }

  it('submits the previewed default path when the user picks no directory', async () => {
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = {
      previewDesktopShelfID: previewing('/config/PlainShelf/shelves/novels'),
      addDesktopShelf
    };
    const { newShelfName, newShelfEffectiveDirectory, canSubmitAddShelf, onSubmitAddShelf } =
      useShelfForm();

    newShelfName.value = 'Novels';
    await nextTick();
    await vi.waitFor(() => expect(canSubmitAddShelf.value).toBe(true));
    expect(newShelfEffectiveDirectory.value).toBe('/config/PlainShelf/shelves/novels');

    await onSubmitAddShelf();

    expect(addDesktopShelf).toHaveBeenCalledWith({
      name: 'Novels',
      libRoot: '/config/PlainShelf/shelves/novels',
      scanInterval: '',
      bookCheckInterval: '',
      readOnly: false,
      createLibRoot: true
    });
  });

  it('keeps a directory the user chose when the name changes afterwards', async () => {
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = {
      previewDesktopShelfID: previewing('/config/PlainShelf/shelves/novels'),
      addDesktopShelf
    };
    const {
      newShelfName,
      newShelfLocationMode,
      newShelfDirectory,
      newShelfEffectiveDirectory,
      onSubmitAddShelf
    } = useShelfForm();

    newShelfLocationMode.value = 'existing';
    newShelfDirectory.value = '/mnt/books';
    newShelfName.value = 'Novels';
    await nextTick();
    await vi.waitFor(() => expect(newShelfEffectiveDirectory.value).toBe('/mnt/books'));

    await onSubmitAddShelf();

    expect(addDesktopShelf).toHaveBeenCalledWith(
      expect.objectContaining({ libRoot: '/mnt/books' })
    );
  });

  it('drops a late default path after the form is reset', async () => {
    let resolveLate: ((value: { id: string; defaultPath: string }) => void) | undefined;
    provider.value = {
      previewDesktopShelfID: vi.fn(
        () =>
          new Promise<{ id: string; defaultPath: string }>((resolve) => {
            resolveLate = resolve;
          })
      )
    };
    const { newShelfName, newShelfIDPreview, newShelfEffectiveDirectory, openAddShelfModal } =
      useShelfForm();

    newShelfName.value = 'Novels';
    await nextTick();
    openAddShelfModal();
    resolveLate?.({ id: 'novels', defaultPath: '/config/PlainShelf/shelves/novels' });
    await Promise.resolve();
    await Promise.resolve();

    expect(newShelfIDPreview.value).toBe('');
    expect(newShelfEffectiveDirectory.value).toBe('');
  });

  it('drops the previous default while the next name is being previewed', async () => {
    let pending: ((value: { id: string; defaultPath: string }) => void) | undefined;
    provider.value = {
      previewDesktopShelfID: vi.fn((name: string) => {
        if (name === 'Novels') {
          return Promise.resolve({ id: 'novels', defaultPath: '/shelves/novels' });
        }
        return new Promise<{ id: string; defaultPath: string }>((resolve) => {
          pending = resolve;
        });
      }),
      addDesktopShelf: vi.fn(() => Promise.resolve())
    };
    const { newShelfName, newShelfIDPreview, newShelfEffectiveDirectory, canSubmitAddShelf } =
      useShelfForm();

    newShelfName.value = 'Novels';
    await nextTick();
    await vi.waitFor(() => expect(newShelfEffectiveDirectory.value).toBe('/shelves/novels'));

    newShelfName.value = 'Poetry';
    await nextTick();
    expect(newShelfEffectiveDirectory.value).toBe('');
    expect(newShelfIDPreview.value).toBe('');
    expect(canSubmitAddShelf.value).toBe(false);

    pending?.({ id: 'poetry', defaultPath: '/shelves/poetry' });
    await vi.waitFor(() => expect(newShelfEffectiveDirectory.value).toBe('/shelves/poetry'));
  });

  it('never pairs the default directory with read-only', async () => {
    provider.value = {
      previewDesktopShelfID: previewing('/config/PlainShelf/shelves/novels'),
      addDesktopShelf: vi.fn(() => Promise.resolve())
    };
    const {
      newShelfName,
      newShelfLocationMode,
      newShelfReadOnly,
      newShelfDirectory,
      newShelfEffectiveDirectory
    } = useShelfForm();

    newShelfName.value = 'Novels';
    newShelfLocationMode.value = 'existing';
    newShelfReadOnly.value = true;
    newShelfDirectory.value = '/mnt/archive';
    await nextTick();
    expect(newShelfEffectiveDirectory.value).toBe('/mnt/archive');

    newShelfLocationMode.value = 'new';
    await nextTick();
    expect(newShelfReadOnly.value).toBe(false);
    await vi.waitFor(() =>
      expect(newShelfEffectiveDirectory.value).toBe('/config/PlainShelf/shelves/novels')
    );
  });

  it('cannot submit off the desktop, where there is no default to fall back on', async () => {
    provider.value = { addDesktopShelf: vi.fn(() => Promise.resolve()) };
    const { newShelfName, canSubmitAddShelf } = useShelfForm();

    newShelfName.value = 'Novels';
    await nextTick();
    await Promise.resolve();
    expect(canSubmitAddShelf.value).toBe(false);
  });

  it('creates a shelf on the default branch with no intervals and read-only off', async () => {
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = {
      previewDesktopShelfID: previewing('/config/PlainShelf/shelves/novels'),
      addDesktopShelf
    };
    const { newShelfName, newShelfLocationMode, canSubmitAddShelf, onSubmitAddShelf } =
      useShelfForm();

    newShelfName.value = 'Novels';
    expect(newShelfLocationMode.value).toBe('new');
    await nextTick();
    await vi.waitFor(() => expect(canSubmitAddShelf.value).toBe(true));

    await onSubmitAddShelf();
    expect(addDesktopShelf).toHaveBeenCalledWith({
      name: 'Novels',
      libRoot: '/config/PlainShelf/shelves/novels',
      scanInterval: '',
      bookCheckInterval: '',
      readOnly: false,
      createLibRoot: true
    });
  });

  it('sends the read-only choice made on the existing-folder branch', async () => {
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = {
      previewDesktopShelfID: previewing('/config/PlainShelf/shelves/novels'),
      addDesktopShelf
    };
    const { newShelfName, newShelfLocationMode, newShelfDirectory, newShelfReadOnly, onSubmitAddShelf } =
      useShelfForm();

    newShelfName.value = 'Archive';
    newShelfLocationMode.value = 'existing';
    newShelfDirectory.value = '/mnt/archive';
    newShelfReadOnly.value = true;
    await nextTick();

    await onSubmitAddShelf();
    expect(addDesktopShelf).toHaveBeenCalledWith(
      expect.objectContaining({ libRoot: '/mnt/archive', readOnly: true })
    );
  });

  it('says the existing folder was not found and keeps the dialog open', async () => {
    provider.value = {
      addDesktopShelf: vi.fn(() => Promise.reject(new Error('SHELF_FOLDER_NOT_FOUND')))
    };
    const form = useShelfForm();
    form.openAddShelfModal();
    form.pickShelfLocation('existing');
    form.newShelfName.value = 'Archive';
    form.newShelfDirectory.value = '/mnt/typo';
    await nextTick();

    await form.onSubmitAddShelf();
    expect(form.addShelfError.value).toBe(
      'This folder was not found. Check the path, or connect the drive it is on.'
    );
    expect(form.showAddShelfModal.value).toBe(true);
  });

  it.each([
    ['SHELF_FOLDER_LISTED:novels', 'This folder is already the shelf “My Novels”. Choose another folder.'],
    [
      'SHELF_FOLDER_LOCKED',
      'This folder is open in another PlainShelf, on this computer or another one. Close it there and try again, or add it as read-only.'
    ]
  ])('explains %s and keeps the dialog open', async (code, message) => {
    provider.value = {
      listShelfDetails: vi.fn(() => Promise.resolve([{ id: 'novels', name: 'My Novels' }])),
      addDesktopShelf: vi.fn(() => Promise.reject(new Error(code)))
    };
    const form = useShelfForm();
    await form.fetchShelves();
    form.openAddShelfModal();
    form.pickShelfLocation('existing');
    form.newShelfName.value = 'Again';
    form.newShelfDirectory.value = '/mnt/novels';
    await nextTick();

    await form.onSubmitAddShelf();
    expect(form.addShelfError.value).toBe(message);
    expect(form.showAddShelfModal.value).toBe(true);
  });

  it('refuses a relative folder before it reaches the backend', async () => {
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = {
      previewDesktopShelfID: previewing('/config/PlainShelf/shelves/novels'),
      addDesktopShelf
    };
    const {
      newShelfName,
      newShelfLocationMode,
      newShelfDirectory,
      newShelfDirectoryError,
      canSubmitAddShelf,
      onSubmitAddShelf
    } = useShelfForm();

    newShelfName.value = 'Archive';
    newShelfLocationMode.value = 'existing';
    newShelfDirectory.value = 'books/archive';
    await nextTick();

    expect(newShelfDirectoryError.value).not.toBe('');
    expect(canSubmitAddShelf.value).toBe(false);
    await onSubmitAddShelf();
    expect(addDesktopShelf).not.toHaveBeenCalled();

    newShelfDirectory.value = '/mnt/archive';
    await nextTick();
    expect(newShelfDirectoryError.value).toBe('');
    expect(canSubmitAddShelf.value).toBe(true);
  });
});

describe('useShelfManagement openShelfFolder', () => {
  it('asks the provider to reveal the shelf folder', async () => {
    const openDesktopShelfFolder = vi.fn(() => Promise.resolve());
    provider.value = { openDesktopShelfFolder };
    const { openShelfFolder, shelfOpError } = useShelfForm();

    await openShelfFolder('my-books');
    expect(openDesktopShelfFolder).toHaveBeenCalledWith('my-books');
    expect(shelfOpError.value).toBe('');
  });

  it('surfaces a reveal failure on the panel', async () => {
    provider.value = {
      openDesktopShelfFolder: vi.fn(() => Promise.reject(new Error('boom')))
    };
    const { openShelfFolder, shelfOpError } = useShelfForm();

    await openShelfFolder('my-books');
    expect(shelfOpError.value).toBe('boom');
  });

  it('is a no-op when the provider cannot reveal folders', async () => {
    provider.value = {};
    const { openShelfFolder, shelfOpError } = useShelfForm();

    await openShelfFolder('my-books');
    expect(shelfOpError.value).toBe('');
  });
});

describe('useShelfManagement read-only shelves', () => {
  it('creates a shelf with the read-only toggle as it was left', async () => {
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = { addDesktopShelf };
    const { newShelfName, newShelfLocationMode, newShelfDirectory, newShelfReadOnly, onSubmitAddShelf } =
      useShelfForm();

    newShelfName.value = 'Archive';
    newShelfLocationMode.value = 'existing';
    newShelfDirectory.value = '/mnt/archive';
    newShelfReadOnly.value = true;
    await nextTick();
    await onSubmitAddShelf();

    expect(addDesktopShelf).toHaveBeenCalledWith({
      name: 'Archive',
      libRoot: '/mnt/archive',
      scanInterval: '',
      bookCheckInterval: '',
      readOnly: true,
      createLibRoot: false
    });
  });

  it('clears the read-only toggle and the location branch when the form is reopened', async () => {
    provider.value = { addDesktopShelf: vi.fn(() => Promise.resolve()) };
    const { newShelfLocationMode, newShelfDirectory, newShelfReadOnly, openAddShelfModal } =
      useShelfForm();

    newShelfLocationMode.value = 'existing';
    newShelfDirectory.value = '/mnt/archive';
    newShelfReadOnly.value = true;
    openAddShelfModal();

    expect(newShelfLocationMode.value).toBe('new');
    expect(newShelfDirectory.value).toBe('');
    expect(newShelfReadOnly.value).toBe(false);
  });

  it('loads a shelf read-only state into the modify form and sends the change back', async () => {
    const modifyDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = {
      getDesktopShelfDetails: vi.fn(() =>
        Promise.resolve({
          id: 'archive',
          name: 'Archive',
          path: '/mnt/archive',
          scan_interval: '10m',
          book_check_interval: '5m',
          read_only: true
        })
      ),
      modifyDesktopShelf
    };
    const {
      requestModifyShelf,
      modifyShelfReadOnly,
      modifyShelfBookCheckInterval,
      onSubmitModifyShelf
    } = useShelfForm();

    await requestModifyShelf({ id: 'archive', name: 'Archive' });
    expect(modifyShelfReadOnly.value).toBe(true);
    expect(modifyShelfBookCheckInterval.value).toBe('5m');

    modifyShelfReadOnly.value = false;
    await onSubmitModifyShelf();

    expect(modifyDesktopShelf).toHaveBeenCalledWith({
      shelfID: 'archive',
      name: 'Archive',
      scanInterval: '10m',
      bookCheckInterval: '5m',
      readOnly: false
    });
  });
});

describe('useShelfManagement remote shelves', () => {
  async function fillRemote(m: ReturnType<typeof useShelfManagement>, secret: string) {
    m.newShelfName.value = 'Living room';
    m.pickShelfLocation('remote');
    m.newShelfSourceURL.value = ' http://192.168.1.20:20001/dav/default_shelf/ ';
    m.newShelfSourceSecret.value = secret;
    await nextTick();
  }

  it('checks the source with the typed token, then adds it as a virtual shelf', async () => {
    const checkDesktopShelfSource = vi.fn(() => Promise.resolve({ books: 4 }));
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = { checkDesktopShelfSource, addDesktopShelf };
    const m = useShelfForm();
    await fillRemote(m, 'tok');
    expect(m.canSubmitAddShelf.value).toBe(true);

    await m.onSubmitAddShelf();

    const remote = {
      source: 'plainshelf',
      url: 'http://192.168.1.20:20001/dav/default_shelf/',
      username: '',
      secret: 'tok'
    };
    expect(checkDesktopShelfSource).toHaveBeenCalledWith(remote);
    expect(addDesktopShelf).toHaveBeenCalledWith({
      name: 'Living room',
      libRoot: '',
      scanInterval: '',
      bookCheckInterval: '',
      readOnly: true,
      createLibRoot: false,
      remote
    });
    expect(m.showAddShelfModal.value).toBe(false);
    expect(m.newShelfSourceSecret.value).toBe('');
  });

  it.each([
    ['SOURCE_UNAUTHORIZED', 'Wrong token: the source refused it.'],
    ['SOURCE_UNAVAILABLE', 'Cannot connect to the source.']
  ])('reports %s without adding the shelf', async (code, message) => {
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = {
      checkDesktopShelfSource: vi.fn(() => Promise.resolve({ code, books: 0 })),
      addDesktopShelf
    };
    const m = useShelfForm();
    m.showAddShelfModal.value = true;
    await fillRemote(m, 'tok');

    await m.onSubmitAddShelf();

    expect(m.remoteCheck.error.value).toBe(message);
    expect(addDesktopShelf).not.toHaveBeenCalled();
    expect(m.showAddShelfModal.value).toBe(true);
  });

  it('needs a token for a PlainShelf export but not for WebDAV', async () => {
    provider.value = {};
    const m = useShelfForm();
    await fillRemote(m, '');
    expect(m.canSubmitAddShelf.value).toBe(false);

    m.newShelfSourceKind.value = 'webdav';
    await nextTick();
    expect(m.canSubmitAddShelf.value).toBe(true);

    m.newShelfSourceUsername.value = 'reader';
    await nextTick();
    expect(m.canSubmitAddShelf.value).toBe(false);
  });

  it('sends a username only for WebDAV', async () => {
    const checkDesktopShelfSource = vi.fn(() => Promise.resolve({ books: 0 }));
    provider.value = { checkDesktopShelfSource, addDesktopShelf: vi.fn(() => Promise.resolve()) };
    const m = useShelfForm();
    await fillRemote(m, 'pw');
    m.newShelfSourceUsername.value = 'reader';

    await m.onSubmitAddShelf();
    expect(checkDesktopShelfSource).toHaveBeenLastCalledWith(expect.objectContaining({ username: '' }));

    await fillRemote(m, 'pw');
    m.newShelfSourceKind.value = 'webdav';
    m.newShelfSourceUsername.value = 'reader';
    await m.onSubmitAddShelf();
    expect(checkDesktopShelfSource).toHaveBeenLastCalledWith(
      expect.objectContaining({ source: 'webdav', username: 'reader' })
    );
  });

  it('shows a virtual shelf by its address and locks its read-only toggle', async () => {
    provider.value = {
      getDesktopShelfDetails: vi.fn(() =>
        Promise.resolve({
          id: 'nas',
          name: 'NAS',
          path: '',
          scan_interval: '',
          book_check_interval: '',
          read_only: true,
          source: 'webdav',
          url: 'https://nas.example/dav/books/',
          username: 'reader'
        })
      )
    };
    const m = useShelfForm();
    await m.requestModifyShelf({ id: 'nas', name: 'NAS' });
    expect(m.modifyShelfPath.value).toBe('https://nas.example/dav/books/');
    expect(m.modifyShelfIsVirtual.value).toBe(true);
  });
});

vi.mock('@/providers/platformCapabilities', () => ({
  getPlatformCapabilities: () => ({
    shelves: {
      browserStorage: provider.value.browserStorage,
      previewLANShareQR: provider.value.previewLANShareQR,
      importLANShareQR: provider.value.importLANShareQR,
      listShelfDetails: provider.value.listShelfDetails,
      retryShelf: provider.value.retryShelf,
      previewShelfID: provider.value.previewDesktopShelfID,
      addShelf: provider.value.addDesktopShelf,
      checkShelfSource: provider.value.checkDesktopShelfSource,
      getShelfDetails: provider.value.getDesktopShelfDetails,
      modifyShelf: provider.value.modifyDesktopShelf,
      removeShelf: provider.value.removeDesktopShelf
    },
    openShelfFolder: provider.value.openDesktopShelfFolder,
    chooseShelfDirectory: provider.value.openDesktopShelfDirectory,
    notifyImportFinished: provider.value.notifyImportFinished
  })
}));

it('loads configured failed virtual shelves and refreshes runtime shelves after retry', async () => {
  const remote = {
    id: 'failed',
    name: 'Remote',
    source: 'webdav',
    url: 'https://example.test/',
    read_only: true,
    open_error: 'unavailable'
  };
  const listShelfDetails = vi.fn().mockResolvedValue([remote]);
  const retryShelf = vi.fn().mockImplementation(async () => {
    listShelfDetails.mockResolvedValue([{ ...remote, open_error: '' }]);
  });
  provider.value = { listShelfDetails, retryShelf };
  const m = useShelfForm();
  await m.ensureShelvesLoaded();
  expect(m.shelves.value[0]).toMatchObject({
    id: 'failed',
    source: 'webdav',
    open_error: 'unavailable'
  });
  await m.retryShelf('failed');
  expect(retryShelf).toHaveBeenCalledWith('failed');
  expect(m.shelves.value[0]?.open_error).toBe('');
  expect(m.retryingShelfIDs.value.size).toBe(0);
  retryShelf.mockRejectedValue(new Error('secret must never be displayed'));
  await m.retryShelf('failed');
  expect(m.shelfOpError.value).toContain('Could not open this virtual shelf');
  expect(m.shelfOpError.value).not.toContain('secret');
});

it('does not blame the network when a local shelf fails to open again', async () => {
  const local = { id: 'usb', name: 'USB', source: '', url: '', read_only: false, open_error: 'locked' };
  provider.value = {
    listShelfDetails: vi.fn().mockResolvedValue([local]),
    retryShelf: vi.fn().mockRejectedValue(new Error('locked'))
  };
  const m = useShelfForm();
  await m.ensureShelvesLoaded();
  await m.retryShelf('usb');
  expect(m.shelfOpError.value).toBe('Could not open this shelf.');
});

describe('LAN QR import', () => {
  const listed = [{ id: 'one', name: 'One', url: 'http://lan/dav/one/' }];
  it('previews without importing, requires confirmation, and clears secret text after results', async () => {
    const previewLANShareQR = vi.fn().mockResolvedValue(listed);
    const importLANShareQR = vi.fn().mockResolvedValue([
      { name: 'One', url: listed[0].url, status: 'added' },
      { name: 'Two', url: 'http://lan/dav/two/', status: 'exists' },
      { name: 'Three', url: 'http://lan/dav/three/', status: 'failed' }
    ]);
    const notifyImportFinished = vi.fn().mockResolvedValue(undefined);
    provider.value = { previewLANShareQR, importLANShareQR, notifyImportFinished };
    const form = useShelfForm();
    form.openAddShelfModal();
    form.pickShelfLocation('qr');
    form.qrText.value = 'secret JSON';
    expect(form.canSubmitAddShelf.value).toBe(false);
    await form.previewQR();
    expect(importLANShareQR).not.toHaveBeenCalled();
    expect(form.qrShelves.value).toEqual(listed);
    expect(form.canSubmitAddShelf.value).toBe(true);
    await form.onSubmitAddShelf();
    expect(importLANShareQR).toHaveBeenCalledWith('secret JSON');
    expect(form.qrText.value).toBe('');
    expect(form.qrResults.value[0].status).toBe('added');
    expect(notifyImportFinished).toHaveBeenCalledWith('Import finished', 'Added 1 shelf, 1 failed.');
    expect(notifyImportFinished.mock.calls[0][1]).not.toContain('lan/dav');
    expect(form.showAddShelfModal.value).toBe(true);
    form.closeAddShelfModal();
    expect(form.qrResults.value).toEqual([]);
  });
  it('invalidates the preview on edits and ignores a stale async response', async () => {
    let resolve!: (value: typeof listed) => void;
    provider.value = { previewLANShareQR: vi.fn(() => new Promise((r) => { resolve = r; })) };
    const form = useShelfForm();
    form.pickShelfLocation('qr');
    form.qrText.value = 'first';
    const pending = form.previewQR();
    form.qrText.value = 'second';
    resolve(listed);
    await pending;
    expect(form.qrShelves.value).toEqual([]);
    expect(form.canSubmitAddShelf.value).toBe(false);
  });
  it('explains text that is not a share without the parser wording', async () => {
    const message = 'github.com/voilelab/plainshelf/internal/lanshare.Parse: invalid QR JSON';
    provider.value = { previewLANShareQR: vi.fn().mockRejectedValue(new Error(message)) };
    const form = useShelfForm();
    form.pickShelfLocation('qr');
    form.qrText.value = 'hello';
    await form.previewQR();
    expect(form.addShelfError.value).toContain('not a complete LAN share');
    expect(form.addShelfError.value).not.toContain('lanshare');
  });
  it('surfaces parser rejection and clears pasted secrets when cancelled', async () => {
    provider.value = { previewLANShareQR: vi.fn().mockRejectedValue(new Error('unsupported QR version')) };
    const form = useShelfForm();
    form.openAddShelfModal();
    form.pickShelfLocation('qr');
    form.qrText.value = 'secret JSON';
    await form.previewQR();
    expect(form.addShelfError.value).toContain('different version of PlainShelf');
    expect(form.canSubmitAddShelf.value).toBe(false);
    form.closeAddShelfModal();
    expect(form.qrText.value).toBe('');
  });
});

describe('useShelfManagement add-shelf steps', () => {
  it('starts on the source picker and submits nothing until a source is picked', () => {
    provider.value = {};
    const m = useShelfManagement();
    m.openAddShelfModal();
    expect(m.addShelfStep.value).toBe('pick');
    expect(m.canSubmitAddShelf.value).toBe(false);

    m.pickShelfLocation('existing');
    expect(m.addShelfStep.value).toBe('form');
    expect(m.newShelfLocationMode.value).toBe('existing');

    m.backToShelfLocations();
    expect(m.addShelfStep.value).toBe('pick');
  });
});

describe('useShelfManagement in the browser demo', () => {
  it('adds a browser shelf from a name alone', async () => {
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = { browserStorage: true, addDesktopShelf };
    const { newShelfName, canSubmitAddShelf, onSubmitAddShelf } = useShelfForm();

    newShelfName.value = 'Novels';
    await nextTick();
    expect(canSubmitAddShelf.value).toBe(true);
    await onSubmitAddShelf();
    expect(addDesktopShelf).toHaveBeenCalledWith(expect.objectContaining({ name: 'Novels', libRoot: '' }));
  });

  it('takes a chosen folder name without asking for a full path', async () => {
    const addDesktopShelf = vi.fn(() => Promise.resolve());
    provider.value = {
      browserStorage: true,
      addDesktopShelf,
      openDesktopShelfDirectory: vi.fn(() => Promise.resolve('My Books'))
    };
    const management = useShelfManagement();
    management.pickShelfLocation('existing');
    management.newShelfName.value = 'Mine';
    expect(management.canSubmitAddShelf.value).toBe(false);

    await management.onBrowseShelfDirectory();
    expect(management.newShelfDirectory.value).toBe('My Books');
    expect(management.newShelfDirectoryError.value).toBe('');
    expect(management.canSubmitAddShelf.value).toBe(true);
    await management.onSubmitAddShelf();
    expect(addDesktopShelf).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mine', libRoot: 'My Books' }));
  });

  it('shows why a chosen folder was refused', async () => {
    provider.value = {
      browserStorage: true,
      openDesktopShelfDirectory: vi.fn(() => Promise.reject(new Error('Cannot use "Photos"')))
    };
    const management = useShelfManagement();
    management.pickShelfLocation('existing');

    await management.onBrowseShelfDirectory();
    expect(management.addShelfError.value).toBe('Cannot use "Photos"');
    expect(management.newShelfDirectory.value).toBe('');
  });
});

describe('useShelfManagement shelf selection', () => {
  const demo = { id: 'demo', name: 'Demo' };
  const novels = { id: 'novels', name: 'Novels' };

  function stubShelves(initial: Array<{ id: string; name: string }>) {
    let listed = initial;
    const listBooks = vi.fn(() => Promise.resolve({ items: [], total: 0 }));
    const listFolders = vi.fn(() => Promise.resolve([]));
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(listed), {
      headers: { 'Content-Type': 'application/json' }
    }))));
    provider.value = {
      browserStorage: true,
      listBooks,
      listFolders,
      addDesktopShelf: vi.fn(async () => { listed = [...listed, novels]; }),
      removeDesktopShelf: vi.fn(async (id: string) => { listed = listed.filter((shelf) => shelf.id !== id); })
    };
    return { listBooks, listFolders };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('explains that a shelf in use was left unchanged', async () => {
    stubShelves([demo, novels]);
    const busy = vi.fn(() => Promise.reject(new Error('SHELF_BUSY')));
    Object.assign(provider.value, { removeDesktopShelf: busy });
    const management = useShelfForm();
    await management.fetchShelves();
    const message = 'This shelf is still in use, for example by a background task. Nothing was changed. Please try again shortly.';

    management.requestRemoveShelf(novels);
    await management.confirmRemoveShelf();
    expect(management.shelfOpError.value).toBe(message);
  });

  it('switches to the added shelf, and back once it is removed', async () => {
    const { listBooks, listFolders } = stubShelves([demo]);
    const store = useShelvesStore();
    await store.fetchShelves();
    expect(store.selectedShelfID.value).toBe('demo');

    const management = useShelfForm();
    management.newShelfName.value = 'Novels';
    await nextTick();
    await management.onSubmitAddShelf();

    expect(management.addShelfError.value).toBe('');
    expect(store.selectedShelfID.value).toBe('novels');
    expect(listBooks).toHaveBeenCalledOnce();
    expect(listFolders).toHaveBeenCalledOnce();

    management.requestRemoveShelf(novels);
    await management.confirmRemoveShelf();
    expect(store.selectedShelfID.value).toBe('demo');
    expect(listBooks).toHaveBeenCalledTimes(2);
  });
});
