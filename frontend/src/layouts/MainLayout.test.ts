// @vitest-environment jsdom
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';

const api = vi.hoisted(() => ({
  listShelves: vi.fn(),
  getReadOnlyMode: vi.fn(),
  createFolder: vi.fn(),
  renameFolder: vi.fn(),
  deleteFolder: vi.fn()
}));

vi.mock('@/api/shelves', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/shelves')>()),
  listShelves: api.listShelves
}));
vi.mock('@/api/mode', () => ({ getReadOnlyMode: api.getReadOnlyMode }));
vi.mock('@/api/folders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/folders')>()),
  createFolder: api.createFolder,
  renameFolder: api.renameFolder,
  deleteFolder: api.deleteFolder
}));

const { default: MainLayout } = await import('./MainLayout.vue');
const { setLocale } = await import('@/i18n');
const { setActiveShelfID } = await import('@/api/client');
const { FolderNotEmptyError } = await import('@/api/folderErrors');
const { getBookshelfProvider, registerShell } = await import('@/providers');
const { useBookStore } = await import('@/composables/useBookStore');
const { useFolderStore } = await import('@/composables/useFolderStore');
const { useServerMode } = await import('@/composables/useServerMode');
const { useShelfBackdrop } = await import('@/composables/useShelfBackdrop');
const { useShelvesStore } = await import('@/composables/useShelvesStore');

const provider = getBookshelfProvider();
const shelvesStore = useShelvesStore();
const folderStore = useFolderStore();
const bookStore = useBookStore();
const serverMode = useServerMode();

let listedFolders: string[] = [];

async function flush(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await new Promise((resolve) => setTimeout(resolve));
  }
}

async function mountLayout(path = '/books'): Promise<{ host: HTMLElement; router: Router }> {
  const page = defineComponent({ render: () => h('div', { class: 'routed-page' }) });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/books', name: 'library', component: page, meta: { shelfBackdrop: true } },
      { path: '/settings', name: 'settings', component: page, meta: { shelfOptional: true } },
      { path: '/:rest(.*)*', component: page }
    ]
  });
  await router.push(path);
  const { host } = mount(MainLayout, { plugins: [router] });
  await flush();
  return { host, router };
}

function byText(selector: string, text: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>(selector)].find(
    (el) => el.textContent?.trim() === text
  );
  if (!found) {
    throw new Error(`no ${selector} reading "${text}"`);
  }
  return found;
}

function byLabel(label: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  if (!found) {
    throw new Error(`nothing labelled "${label}"`);
  }
  return found;
}

function folderLabels(): string[] {
  return [...document.querySelectorAll('.folder-node .sidebar-nav-item-label')].map(
    (el) => el.textContent?.trim() ?? ''
  );
}

async function chooseFolderAction(folder: string, action: string): Promise<void> {
  byText('.folder-node .sidebar-nav-item-label', folder).dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
  );
  await flush();
  byText('[role="menuitem"]', action).click();
  await flush();
}

async function fillDialog(value: string): Promise<void> {
  const input = document.querySelector<HTMLInputElement>('[role="alertdialog"] input, [role="dialog"] input')!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flush();
}

async function clickDialogButton(text: string): Promise<void> {
  byText('[role="alertdialog"] button, [role="dialog"] button', text).click();
  await flush();
}

function openDialogs(): number {
  return document.querySelectorAll('[role="alertdialog"], [role="dialog"]').length;
}

beforeEach(() => {
  window.localStorage.clear();
  setLocale('en');
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: false,
    media,
    addEventListener() {},
    removeEventListener() {}
  }));
  const measure = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const rect = measure.call(this);
    return this.classList.contains('layout-splitter') ? { ...rect, width: 1200 } : rect;
  });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;

  shelvesStore.shelves.value = [];
  shelvesStore.loaded.value = false;
  shelvesStore.error.value = '';
  shelvesStore.selectedShelfID.value = '';
  setActiveShelfID('');
  folderStore.folders.value = [];
  folderStore.loaded.value = false;
  bookStore.books.value = [];
  serverMode.readOnly.value = false;

  listedFolders = ['Fiction', 'History'];
  api.listShelves.mockReset().mockResolvedValue([
    { id: 'main', name: 'Main', readOnly: false },
    { id: 'archive', name: 'Archive', readOnly: false }
  ]);
  api.getReadOnlyMode.mockReset().mockResolvedValue(false);
  api.createFolder.mockReset().mockResolvedValue(undefined);
  api.renameFolder.mockReset().mockResolvedValue(undefined);
  api.deleteFolder.mockReset().mockResolvedValue(undefined);
  vi.spyOn(provider, 'listFolders').mockImplementation(async () => [...listedFolders]);
  vi.spyOn(provider, 'listFolderMeta').mockResolvedValue({ icons: [], folders: {} });
  vi.spyOn(provider, 'listBooks').mockResolvedValue({ items: [], page: 1, page_size: 1, total: 0 } as never);
});

afterEach(() => {
  registerShell(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MainLayout sidebar', () => {
  it('collapses to the icon rail and expands back', async () => {
    const { host } = await mountLayout();
    expect(host.querySelector('.sidebar-inner')).not.toBeNull();
    expect(host.querySelector('.sidebar-rail-nav')).toBeNull();

    expect(host.querySelector('.topbar .brand')?.classList.contains('brand-in-sidebar')).toBe(true);

    byLabel('Collapse sidebar').click();
    await flush();

    expect(host.querySelector('.topbar .brand')?.classList.contains('brand-in-sidebar')).toBe(false);
    expect(host.querySelector('.sidebar-inner')).toBeNull();
    expect(host.querySelector('.sidebar')?.classList.contains('sidebar-rail')).toBe(true);
    const rail = [...host.querySelectorAll('.sidebar-rail-nav a')].map((el) => el.getAttribute('aria-label'));
    expect(rail).toEqual(['Home', 'Recently Read', 'Series', 'Trash', 'Logs', 'Settings']);

    byLabel('Expand sidebar').click();
    await flush();

    expect(host.querySelector('.sidebar-inner')).not.toBeNull();
    expect(host.querySelector('.sidebar-rail-nav')).toBeNull();
  });

  it('keeps a folded section folded across a rail round trip', async () => {
    const { host } = await mountLayout();
    const folders = () => host.querySelector<HTMLElement>('#sidebar-section-folders')!;
    const toggle = () => host.querySelector<HTMLElement>('[aria-controls="sidebar-section-folders"]')!;
    expect(folders().style.display).toBe('');

    toggle().click();
    await flush();
    expect(folders().style.display).toBe('none');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');

    byLabel('Collapse sidebar').click();
    await flush();
    byLabel('Expand sidebar').click();
    await flush();

    expect(folders().style.display).toBe('none');
  });

  it('lists the sections and links in order', async () => {
    const { host } = await mountLayout();

    const sections = [...host.querySelectorAll('.sidebar-section')].map((el) => el.getAttribute('aria-label'));
    expect(sections).toEqual(['Shelf', 'Library', 'Folders', 'Manage']);
    const links = [...host.querySelectorAll('.sidebar-inner a.sidebar-nav-item')].map((el) => el.getAttribute('href'));
    expect(links).toEqual([
      '/home', '/read-history', '/series', '/trash', '/duplicates', '/similar', '/admin/logs', '/settings'
    ]);
  });
});

describe('MainLayout shelf picker', () => {
  it('switches shelf, reloads folders and books, and returns to the library', async () => {
    const { host, router } = await mountLayout('/settings');
    expect(folderLabels()).toEqual(['Fiction', 'History']);
    listedFolders = ['Old papers'];
    vi.mocked(provider.listBooks).mockClear();

    host.querySelector('.sidebar-shelf-select')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await flush();
    byText('[role="option"]', 'Archive').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await flush();

    expect(shelvesStore.selectedShelfID.value).toBe('archive');
    expect(folderLabels()).toEqual(['Old papers']);
    expect(provider.listBooks).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.fullPath).toBe('/books?page=1');
  });
});

describe('MainLayout folders', () => {
  it('creates a top-level folder and opens it', async () => {
    const { router } = await mountLayout();
    api.createFolder.mockImplementation(async (path: string) => {
      listedFolders.push(path);
    });

    byLabel('Add folder').click();
    await flush();
    await fillDialog('Poetry');
    await clickDialogButton('Create');

    expect(api.createFolder).toHaveBeenCalledWith('Poetry');
    expect(folderLabels()).toEqual(['Fiction', 'History', 'Poetry']);
    expect(router.currentRoute.value.query.folders).toBe('Poetry');
    expect(openDialogs()).toBe(0);
  });

  it('renames the open folder and follows it', async () => {
    const { router } = await mountLayout('/books?folders=Fiction');
    api.renameFolder.mockImplementation(async () => {
      listedFolders = ['History', 'Novels'];
    });

    await chooseFolderAction('Fiction', 'Rename');
    await fillDialog('Novels');
    await clickDialogButton('Rename');

    expect(api.renameFolder).toHaveBeenCalledWith('Fiction', 'Novels', { confirm: false });
    expect(folderLabels()).toEqual(['History', 'Novels']);
    expect(router.currentRoute.value.query.folders).toBe('Novels');
    expect(openDialogs()).toBe(0);
  });

  it('deletes the open folder and returns to all books', async () => {
    const { router } = await mountLayout('/books?folders=Fiction');
    api.deleteFolder.mockImplementation(async () => {
      listedFolders = ['History'];
    });

    await chooseFolderAction('Fiction', 'Delete');
    expect(api.deleteFolder).not.toHaveBeenCalled();
    await clickDialogButton('Delete');

    expect(api.deleteFolder).toHaveBeenCalledWith('Fiction');
    expect(folderLabels()).toEqual(['History']);
    expect(router.currentRoute.value.query.folders).toBeUndefined();
    expect(openDialogs()).toBe(0);
  });

  it('keeps the delete dialog open and lists what is left', async () => {
    await mountLayout();
    api.deleteFolder.mockRejectedValue(new FolderNotEmptyError(['notes.txt']));

    await chooseFolderAction('Fiction', 'Delete');
    await clickDialogButton('Delete');

    expect(openDialogs()).toBe(1);
    expect(document.querySelector('.delete-modal-error')?.textContent).toContain('notes.txt');
    expect(document.querySelector('.sidebar-error')).toBeNull();
  });
});

describe('MainLayout shelf notices', () => {
  it('does not call the shelf missing while the server mode is still unknown', async () => {
    let releaseMode: (value: boolean) => void = () => {};
    api.getReadOnlyMode.mockReturnValue(new Promise<boolean>((resolve) => { releaseMode = resolve; }));

    const { host } = await mountLayout();
    expect(host.querySelector('.no-shelf-panel')?.textContent).toBe('Loading shelves...');

    releaseMode(false);
    await flush();
    expect(host.querySelector('.no-shelf-panel')).toBeNull();
    expect(host.querySelector('.routed-page')).not.toBeNull();
  });

  it('replaces the page with a settings link when no shelf is configured', async () => {
    api.listShelves.mockResolvedValue([]);

    const { host } = await mountLayout();

    expect(host.querySelector('.routed-page')).toBeNull();
    expect(host.querySelector('.no-shelf-panel h2')?.textContent).toBe('No shelf selected');
    expect(host.querySelector('.no-shelf-panel p')?.textContent).toBe(
      'Configure at least one shelf to browse and read books.'
    );
    const action = host.querySelector('.no-shelf-panel a');
    expect(action?.textContent).toBe('Settings');
    expect(action?.getAttribute('href')).toBe('/settings');
    expect(host.querySelector('#sidebar-section-folders')).toBeNull();
  });

  it('sends the notice to the fix the shell names', async () => {
    api.listShelves.mockResolvedValue([]);
    registerShell({
      createProvider: () => provider,
      shelfUnavailable: () => ({
        messageKey: 'layout.shelf.unusableDescription',
        actionKey: 'layout.shelf.fix',
        fixTo: { path: '/fix', query: { id: 'a' } }
      })
    });

    const { host } = await mountLayout('/books?mobile-shell-preview=1');

    const action = host.querySelector('.no-shelf-panel a');
    expect(action?.textContent).toBe('Fix this shelf');
    expect(action?.getAttribute('href')).toBe('/fix?mobile-shell-preview=1&id=a');
  });

  it('still shows a page that needs no shelf', async () => {
    api.listShelves.mockResolvedValue([]);

    const { host } = await mountLayout('/settings');

    expect(host.querySelector('.routed-page')).not.toBeNull();
    expect(host.querySelector('.no-shelf-panel')).toBeNull();
  });

  it('shows the read-only banner and drops the create button', async () => {
    api.listShelves.mockResolvedValue([{ id: 'main', name: 'Main', readOnly: true }]);

    const { host } = await mountLayout();

    expect(host.querySelector('.read-only-banner')?.textContent).toContain('This shelf is read-only.');
    expect(host.querySelector('.sidebar-section-add')).toBeNull();
  });
});

describe('MainLayout shelf backdrop', () => {
  it('reaches the library pages but not settings', async () => {
    const { host, router } = await mountLayout();
    const { setColor, setPlacement, clear } = useShelfBackdrop();
    await setColor('sage');
    await setPlacement('content');
    await flush();
    expect(host.querySelector('.layout-root.shelf-backdrop-content')).not.toBeNull();

    await router.push('/settings');
    await flush();
    expect(host.querySelector('.layout-root.shelf-backdrop-content')).toBeNull();

    await clear();
  });
});
