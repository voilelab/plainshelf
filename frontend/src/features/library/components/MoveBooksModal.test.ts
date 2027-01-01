// @vitest-environment jsdom
import { createApp, h, nextTick, ref, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createFolder: vi.fn<(path: string) => Promise<void>>(),
  fetchFolders: vi.fn<() => Promise<void>>()
}));

vi.mock('@/components/BaseDialog.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      props: { open: Boolean },
      setup(props, { slots }) {
        return () => (props.open ? h('div', slots.default?.()) : null);
      }
    })
  };
});
vi.mock('@/api/folders', () => ({ createFolder: mocks.createFolder }));
vi.mock('@/composables/useFolderStore', () => ({ useFolderStore: () => ({ fetchFolders: mocks.fetchFolders }) }));

import MoveBooksModal from './MoveBooksModal.vue';
import { setLocale } from '@/i18n';
import { getBookshelfProvider } from '@/providers';

const apps: App[] = [];
const flush = async () => { await Promise.resolve(); await nextTick(); await nextTick(); };

function mountModal(options: string[] = ['Fiction']) {
  const host = document.createElement('div');
  document.body.append(host);
  const submitted: string[] = [];
  const folderOptions = ref(options);
  const app = createApp({
    render: () => h(MoveBooksModal, {
      open: true,
      count: 2,
      options: folderOptions.value,
      onSubmit: (target: string) => submitted.push(target)
    })
  });
  app.mount(host);
  apps.push(app);
  return { host, submitted, folderOptions };
}

function button(host: HTMLElement, label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
  if (!found) throw new Error(`missing button ${label}`);
  return found;
}

async function typeFolderName(host: HTMLElement, name: string): Promise<void> {
  const input = host.querySelector<HTMLInputElement>('.move-books-new-folder input')!;
  input.value = name;
  input.dispatchEvent(new Event('input'));
  await nextTick();
}

beforeEach(() => {
  setLocale('en');
  mocks.createFolder.mockReset().mockResolvedValue();
  mocks.fetchFolders.mockReset().mockResolvedValue();
});

afterEach(() => {
  vi.restoreAllMocks();
  apps.splice(0).forEach((app) => app.unmount());
  document.body.innerHTML = '';
});

describe('MoveBooksModal new folder', () => {
  it('creates a top-level folder, selects it, and moves into it', async () => {
    const { host, submitted } = mountModal();
    await nextTick();

    button(host, 'New folder…').click();
    await nextTick();
    await typeFolderName(host, ' Sci-Fi ');
    button(host, 'Create').click();
    await flush();

    expect(mocks.createFolder).toHaveBeenCalledWith('Sci-Fi');
    expect(mocks.fetchFolders).toHaveBeenCalled();
    expect(host.querySelector<HTMLSelectElement>('select')!.value).toBe('Sci-Fi');

    button(host, 'Move 2 books').click();
    expect(submitted).toEqual(['Sci-Fi']);
  });

  it('creates the folder inside the destination already chosen', async () => {
    const { host } = mountModal(['Fiction']);
    await nextTick();
    const select = host.querySelector<HTMLSelectElement>('select')!;
    select.value = 'Fiction';
    select.dispatchEvent(new Event('change'));
    await nextTick();

    button(host, 'New folder…').click();
    await nextTick();
    expect(host.querySelector('.move-books-new-folder label')?.textContent?.trim()).toBe('New folder in Fiction');
    await typeFolderName(host, 'Classics');
    button(host, 'Create').click();
    await flush();

    expect(mocks.createFolder).toHaveBeenCalledWith('Fiction/Classics');
    expect(select.value).toBe('Fiction/Classics');
  });

  it('rejects a name with a slash and keeps the create form open on failure', async () => {
    const { host } = mountModal();
    await nextTick();
    button(host, 'New folder…').click();
    await nextTick();

    await typeFolderName(host, 'a/b');
    button(host, 'Create').click();
    await flush();
    expect(mocks.createFolder).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Folder name cannot be empty or contain /.');

    mocks.createFolder.mockRejectedValueOnce(new Error('Folder already exists'));
    await typeFolderName(host, 'Fiction');
    button(host, 'Create').click();
    await flush();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Folder already exists');
    expect(host.querySelector('.move-books-new-folder')).not.toBeNull();
    expect(host.querySelector<HTMLSelectElement>('select')!.value).toBe('');
  });

  it('refuses to create a folder through a read-only provider', async () => {
    vi.spyOn(getBookshelfProvider() as { writable: boolean }, 'writable', 'get').mockReturnValue(false);
    const { host } = mountModal();
    await nextTick();
    button(host, 'New folder…').click();
    await nextTick();
    await typeFolderName(host, 'Drafts');
    button(host, 'Create').click();
    await flush();

    expect(mocks.createFolder).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('read-only');
  });

  it('closes the create form with the × button without creating', async () => {
    const { host } = mountModal();
    await nextTick();
    button(host, 'New folder…').click();
    await nextTick();
    await typeFolderName(host, 'Drafts');

    host.querySelector<HTMLButtonElement>('button[aria-label="Cancel new folder"]')!.click();
    await nextTick();

    expect(host.querySelector('.move-books-new-folder')).toBeNull();
    expect(mocks.createFolder).not.toHaveBeenCalled();
    expect([...host.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Cancel')).toHaveLength(1);
  });
});
