import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref, type EffectScope } from 'vue';

const api = vi.hoisted(() => ({
  createFolder: vi.fn(),
  renameFolder: vi.fn(),
  moveFolder: vi.fn(),
  deleteFolder: vi.fn(),
  setFolderIcon: vi.fn(),
  setFolderSortKey: vi.fn(),
  getFolders: vi.fn(),
  getFolderMeta: vi.fn()
}));

vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/api/folders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/folders')>()),
  ...api
}));
vi.mock('@/composables/useBookStore', () => ({
  useBookStore: () => ({ books: ref([]), fetchBooks: vi.fn() })
}));
const writesEnabled = ref(true);
vi.mock('@/composables/useWriteAccess', () => ({
  useWriteAccess: () => ({
    writesEnabled,
    writeDisabledMessageKey: ref('layout.readOnly.writeDisabled'),
    outgoingCopyEnabled: ref(true)
  })
}));

const { useFolderManagement } = await import('./useFolderManagement');
const { FolderMetaConflictError } = await import('@/api/folderErrors');
const { NsfwRevealConfirmationError } = await import('@/api/folders');
const { setActiveShelfID } = await import('@/api/client');
const { getBookshelfProvider } = await import('@/providers');
const { useFolderStore } = await import('@/composables/useFolderStore');
const { setLocale } = await import('@/i18n');

const provider = getBookshelfProvider();
const lastToFirst = { siblings: ['a', 'b', 'c'], source: 'c', target: 'a', placement: 'before' } as const;
const reorderRequest = () => ({ ...lastToFirst, siblings: [...lastToFirst.siblings] });

let scope: EffectScope;
const openFolders = () => scope.run(() => useFolderManagement())!;

beforeEach(() => {
  scope = effectScope();
  setLocale('en');
  setActiveShelfID('main');
  writesEnabled.value = true;
  useFolderStore().folderMeta.value = {};
  Object.values(api).forEach((fn) => fn.mockReset().mockResolvedValue(undefined));
  api.getFolders.mockResolvedValue(['a', 'b', 'c']);
  api.getFolderMeta.mockResolvedValue({ icons: [], folders: {} });
  Object.defineProperty(provider, 'writable', { value: true, configurable: true });
});

afterEach(() => scope.stop());

describe('folder order', () => {
  it('writes the plan to the shelf it started on and reloads', async () => {
    const folders = openFolders();
    await folders.onReorderFolder(reorderRequest());
    expect(api.setFolderSortKey.mock.calls).toEqual([
      ['c', 1024, '', 'main'],
      ['a', 2048, '', 'main'],
      ['b', 3072, '', 'main']
    ]);
    expect(api.getFolders).toHaveBeenCalledOnce();
    expect(folders.folderOrderError.value).toBe('');
    expect(folders.savingFolderOrder.value).toBe(false);
  });

  it('writes nothing for a drop that keeps the order', async () => {
    await openFolders().onReorderFolder({ ...reorderRequest(), source: 'a', target: 'b' });
    expect(api.setFolderSortKey).not.toHaveBeenCalled();
    expect(api.getFolders).not.toHaveBeenCalled();
  });

  it('stops when the shelf changes partway', async () => {
    api.setFolderSortKey.mockImplementationOnce(async () => setActiveShelfID('archive'));
    const folders = openFolders();
    await folders.onReorderFolder(reorderRequest());
    expect(api.setFolderSortKey.mock.calls).toEqual([['c', 1024, '', 'main']]);
    expect(folders.folderOrderError.value).toContain('Could not save');
  });

  it('reloads after a version conflict partway', async () => {
    api.setFolderSortKey.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('conflict'));
    const folders = openFolders();
    await folders.onReorderFolder(reorderRequest());
    expect(api.setFolderSortKey).toHaveBeenCalledTimes(2);
    expect(api.getFolders).toHaveBeenCalledOnce();
    expect(folders.folderOrderError.value).toContain('Could not save');
  });

  it('reports a metadata reload failure after writing', async () => {
    api.getFolderMeta.mockRejectedValue(new Error('offline'));
    const folders = openFolders();
    await folders.onReorderFolder(reorderRequest());
    expect(folders.folderOrderError.value).toContain('Could not reload');
  });

  it('runs one save at a time', async () => {
    const folders = openFolders();
    const first = folders.onReorderFolder(reorderRequest());
    await folders.onReorderFolder(reorderRequest());
    await first;
    expect(api.setFolderSortKey).toHaveBeenCalledTimes(3);
  });

  it('writes nothing on a read-only shelf', async () => {
    writesEnabled.value = false;
    await openFolders().onReorderFolder(reorderRequest());
    expect(api.setFolderSortKey).not.toHaveBeenCalled();
  });
});

describe('folder write prompts', () => {
  it('reports an icon version conflict', async () => {
    api.setFolderIcon.mockRejectedValue(new FolderMetaConflictError('stale'));
    const folders = openFolders();
    folders.requestChangeFolderIcon('a');
    await folders.confirmChangeFolderIcon({ icon: 'star' });
    expect(folders.folderIconError.value).not.toBe('');
    expect(folders.folderIconError.value).not.toBe('stale');
  });

  it('asks before a move reveals adult books, then confirms', async () => {
    api.moveFolder.mockRejectedValueOnce(new NsfwRevealConfirmationError(2, 'held'));
    const folders = openFolders();
    await folders.onMoveFolder({ folderPath: 'a', targetFolder: 'b' });
    expect(folders.pendingNsfwReveal.value?.hiddenBooks).toBe(2);
    await folders.confirmNsfwReveal();
    expect(api.moveFolder).toHaveBeenLastCalledWith('a', 'b', { confirm: true });
  });
});

describe('a provider without write access', () => {
  type Folders = ReturnType<typeof openFolders>;

  it.each<[keyof typeof api, (folders: Folders) => Promise<void>, (folders: Folders) => string]>([
    ['createFolder', (f) => f.onSubmitCreateFolder({ name: 'x' }), (f) => f.createFolderError.value],
    ['renameFolder', (f) => { f.requestRenameFolder('a'); return f.confirmRenameFolder('x'); }, (f) => f.renameFolderError.value],
    ['moveFolder', (f) => f.onMoveFolder({ folderPath: 'a', targetFolder: 'b' }), (f) => f.folderOperationError.value],
    ['deleteFolder', (f) => { f.requestDeleteFolder('a'); return f.confirmDeleteFolder(); }, (f) => f.deleteFolderError.value],
    ['setFolderIcon', (f) => { f.requestChangeFolderIcon('a'); return f.confirmChangeFolderIcon({ icon: 'star' }); }, (f) => f.folderIconError.value],
    ['setFolderSortKey', (f) => f.onReorderFolder(reorderRequest()), (f) => f.folderOrderError.value]
  ])('refuses %s before any request', async (name, act, error) => {
    Object.defineProperty(provider, 'writable', { value: undefined, configurable: true });
    const folders = openFolders();
    await act(folders);
    expect(api[name]).not.toHaveBeenCalled();
    expect(error(folders)).not.toBe('');
  });
});
