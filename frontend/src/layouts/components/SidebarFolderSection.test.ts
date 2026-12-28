// @vitest-environment jsdom
import { nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';
import type { FolderManagement } from '@/layouts/composables/useFolderManagement';

const store = vi.hoisted(() => ({ fetchFolders: vi.fn() }));
const loading = ref(false);
const error = ref('');
const writesEnabled = ref(true);

vi.mock('@/composables/useFolderStore', () => ({
  useFolderStore: () => ({ loading, error, folderMeta: ref({}), fetchFolders: store.fetchFolders })
}));
vi.mock('@/composables/useWriteAccess', () => ({ useWriteAccess: () => ({ writesEnabled }) }));

const { setLocale } = await import('@/i18n');
const { default: SidebarFolderSection } = await import('./SidebarFolderSection.vue');

function idleFolders() {
  return {
    moveBookError: ref(''),
    deleteFolderError: ref(''),
    folderOperationError: ref(''),
    pendingDeleteFolderPath: ref(''),
    deletingFolderMap: ref({}),
    folderMeta: ref({}),
    currentFolder: ref(undefined),
    folderTree: ref([{ name: 'Fiction', path: 'Fiction', children: [] }]),
    canOpenFolder: ref(false),
    canTransferFolder: ref(false),
    onSelectFolder: vi.fn(),
    openCreateFolderModal: vi.fn()
  };
}

let state: ReturnType<typeof idleFolders>;

function render(): HTMLElement {
  return mount(SidebarFolderSection, {
    props: { collapsed: false, folderManagement: state as unknown as FolderManagement }
  }).host;
}

function errors(host: HTMLElement): string[] {
  return [...host.querySelectorAll('.sidebar-error')].map((el) => el.textContent?.trim() ?? '');
}

beforeEach(() => {
  setLocale('en');
  loading.value = false;
  error.value = '';
  writesEnabled.value = true;
  store.fetchFolders.mockReset();
  state = idleFolders();
});

describe('SidebarFolderSection', () => {
  it('selects a folder and starts a top-level one', () => {
    const host = render();

    [...host.querySelectorAll<HTMLElement>('.sidebar-nav-item-label')]
      .find((el) => el.textContent?.trim() === 'Fiction')!
      .click();
    expect(state.onSelectFolder).toHaveBeenCalledWith('Fiction');

    host.querySelector<HTMLElement>('.sidebar-section-add')!.click();
    expect(state.openCreateFolderModal).toHaveBeenCalledWith('/');
  });

  it('drops the add button when writes are disabled', async () => {
    const host = render();
    writesEnabled.value = false;
    await nextTick();

    expect(host.querySelector('.sidebar-section-add')).toBeNull();
    expect(host.querySelector('.sidebar-header-row')).not.toBeNull();
  });

  it('offers a retry when the folders fail to load', async () => {
    error.value = 'Shelf offline';
    const host = render();

    expect(host.querySelector('.sidebar-folder-error p')?.textContent).toBe('Shelf offline');
    host.querySelector<HTMLElement>('.sidebar-folder-error button')!.click();
    expect(store.fetchFolders).toHaveBeenCalledTimes(1);
  });

  it('leaves a delete error to the dialog while it is open', async () => {
    const host = render();
    state.deleteFolderError.value = 'Not empty';
    state.pendingDeleteFolderPath.value = 'Fiction';
    state.moveBookError.value = 'Book not found.';
    await nextTick();
    expect(errors(host)).toEqual(['Book not found.']);

    state.pendingDeleteFolderPath.value = '';
    await nextTick();
    expect(errors(host)).toEqual(['Book not found.', 'Not empty']);
  });
});
