// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, ref, type App } from 'vue';

const { listFoldersMock, listShelfFoldersMock } = vi.hoisted(() => ({
  listFoldersMock: vi.fn(),
  listShelfFoldersMock: vi.fn()
}));

vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({ listFolders: listFoldersMock }),
  bookshelfWriter: () => ({ listShelfFolders: listShelfFoldersMock })
}));
vi.mock('@/components/BaseDialog.vue', () => ({
  default: { props: ['open', 'title', 'busy'], setup: (_: unknown, { slots }: any) => () => h('div', slots.default?.()) }
}));

const { default: TransferBookModal } = await import('./TransferBookModal.vue');
const { useShelvesStore } = await import('@/composables/useShelvesStore');
const { setLocale } = await import('@/i18n');

const { shelves, selectedShelfID } = useShelvesStore();

let mounted: App | null = null;
const submitted = ref<unknown[]>([]);
const open = ref(true);

function mount(): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  mounted = createApp({
    setup: () => () =>
      h(TransferBookModal, {
        open: open.value,
        bookTitle: 'Dune',
        busy: false,
        started: false,
        finished: false,
        status: 'pending',
        percentage: 0,
        onSubmit: (payload: unknown) => submitted.value.push(payload)
      })
  });
  mounted.mount(host);
  return host;
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await new Promise((resolve) => setTimeout(resolve));
}

function radioValues(host: HTMLElement): string[] {
  return [...host.querySelectorAll<HTMLInputElement>('input[type="radio"]')].map((el) => el.value);
}

beforeEach(() => {
  setLocale('en');
  submitted.value = [];
  open.value = true;
  listShelfFoldersMock.mockReset().mockResolvedValue([]);
  listFoldersMock.mockReset().mockResolvedValue([]);
  shelves.value = [
    { id: 'archive', name: 'Archive', readOnly: true },
    { id: 'main', name: 'Main', readOnly: false },
    { id: 'other', name: 'Other', readOnly: false }
  ];
  selectedShelfID.value = 'main';
});

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  document.body.innerHTML = '';
});

describe('TransferBookModal destinations', () => {
  it('leaves read-only shelves out of the destination list', async () => {
    const host = mount();
    await flush();

    const options = [...host.querySelectorAll('option')]
      .map((el) => (el as HTMLOptionElement).value)
      .filter((value) => value !== '' && value !== '/');
    expect(options).toEqual(['other']);
  });
});

describe('TransferBookModal on a read-only source', () => {
  beforeEach(() => {
    selectedShelfID.value = 'archive';
  });

  it('offers copy alone, with an explanation in place of the move option', async () => {
    const host = mount();
    await flush();

    expect(radioValues(host)).toEqual(['copy']);
    expect(host.textContent).toContain('can only be copied out of it');
  });

  it('keeps both options on a writable source', async () => {
    selectedShelfID.value = 'main';
    const host = mount();
    await flush();

    expect(radioValues(host)).toEqual(['copy', 'move']);
  });
});

describe('TransferBookModal after a shelf switch', () => {
  it('submits copy for a move picked before the source became read-only', async () => {
    selectedShelfID.value = 'main';
    const host = mount();
    await flush();

    const moveRadio = [...host.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
      (el) => el.value === 'move'
    );
    moveRadio!.click();
    await flush();

    selectedShelfID.value = 'archive';
    await flush();
    expect(radioValues(host)).toEqual(['copy']);

    const select = host.querySelector('select') as HTMLSelectElement;
    select.value = 'main';
    select.dispatchEvent(new Event('change'));
    await flush();

    const confirm = [...host.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Transfer'
    );
    confirm?.click();
    await flush();

    expect(submitted.value).toEqual([{ targetShelfId: 'main', targetFolder: '', mode: 'copy' }]);
  });
});

describe('TransferBookModal reopened mid-load', () => {
  it('drops the loading hint and the late folders of the previous visit', async () => {
    let resolveFolders: (folders: string[]) => void = () => {};
    listShelfFoldersMock.mockReturnValue(new Promise((resolve) => (resolveFolders = resolve)));
    const host = mount();
    await flush();

    const select = host.querySelector('select') as HTMLSelectElement;
    select.value = 'other';
    select.dispatchEvent(new Event('change'));
    await flush();
    expect(host.textContent).toContain('Loading folders');

    open.value = false;
    await flush();
    open.value = true;
    await flush();
    expect(host.textContent).not.toContain('Loading folders');

    resolveFolders(['Late']);
    await flush();
    expect(host.textContent).not.toContain('Late');
  });
});
