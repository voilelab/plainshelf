// @vitest-environment jsdom
import { createApp, h, nextTick, shallowReactive, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setLocale } from '@/i18n';

vi.mock('@/composables/useBookStore', async () => {
  const { ref } = await import('vue');
  const books = ref([]);
  return { useBookStore: () => ({ books }) };
});

const { default: FolderTree } = await import('./FolderTree.vue');
const { useBookStore } = await import('@/composables/useBookStore');
const { books } = useBookStore();

function inFolder(...folders: string[]) {
  return { id: folders.join('/'), title: '', authors: [], tags: [], folders };
}

const nodes = [
  { name: 'Fiction', path: 'Fiction', children: [] },
  { name: 'Broken', path: 'Broken', children: [] }
];

let app: App | null = null;

function mount(props: Record<string, unknown>) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const changed: string[] = [];
  const selected: string[] = [];
  app = createApp({
    render: () => h(FolderTree, {
      nodes,
      selected: undefined,
      ...props,
      onChangeIcon: (path: string) => changed.push(path),
      onSelect: (path: string) => selected.push(path)
    })
  });
  app.mount(host);
  return { host, changed, selected };
}

function labels(host: HTMLElement): string[] {
  return [...host.querySelectorAll('.sidebar-nav-item-label')].map((el) => el.textContent?.trim() ?? '');
}

function row(host: HTMLElement, name: string): HTMLElement {
  const label = [...host.querySelectorAll<HTMLElement>('.sidebar-nav-item-label')].find((el) => el.textContent?.trim() === name);
  const item = label?.closest<HTMLElement>('.folder-node');
  if (!item) throw new Error(`no folder row ${name}`);
  return item;
}

async function openMenu(target: HTMLElement): Promise<string[]> {
  target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 }));
  await nextTick();
  await nextTick();
  return [...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim() ?? '');
}

const revealed: string[] = [];

beforeEach(() => {
  setLocale('en');
  revealed.length = 0;
  Element.prototype.scrollIntoView = function (this: Element) {
    revealed.push(this.querySelector('.sidebar-nav-item-label')?.textContent?.trim() ?? '');
  };
});

afterEach(() => {
  books.value = [];
  app?.unmount();
  app = null;
  document.body.innerHTML = '';
});

describe('FolderTree folder icons', () => {
  it('draws each folder with its own icon, and the default without one', () => {
    const { host } = mount({ folderMeta: { Fiction: { icon: 'rocket', version: 'v1', readOnly: false } } });
    expect(row(host, 'Fiction').querySelector('.folder-icon')?.outerHTML).not.toBe(
      row(host, 'Broken').querySelector('.folder-icon')?.outerHTML
    );
  });

  it('offers Change icon on a writable folder and reports the path', async () => {
    const { host, changed } = mount({ folderMeta: {} });
    const items = await openMenu(row(host, 'Fiction'));
    expect(items).toContain('Change icon');

    const changeIcon = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent?.trim() === 'Change icon'
    );
    changeIcon?.click();
    await nextTick();
    expect(changed).toEqual(['Fiction']);
  });

  it('does not offer Change icon on a read-only shelf', async () => {
    const { host } = mount({ readOnly: true, canTransferFolder: true, folderMeta: {} });
    expect(await openMenu(row(host, 'Fiction'))).not.toContain('Change icon');
  });

  it('does not offer Change icon for a folder.json the server will not rewrite', async () => {
    const { host } = mount({ folderMeta: { Broken: { icon: '', version: 'v1', readOnly: true } } });
    expect(await openMenu(row(host, 'Broken'))).not.toContain('Change icon');
  });
});

describe('FolderTree No folder row', () => {
  it('is hidden while every book is in a folder', () => {
    books.value = [inFolder('Fiction')];
    expect(labels(mount({}).host)).toEqual(['Fiction', 'Broken']);
  });

  it('counts top-level books and selects the top level', async () => {
    books.value = [inFolder(), inFolder(), inFolder('Fiction')];
    const { host, selected } = mount({});
    expect(labels(host)).toEqual(['No folder', 'Fiction', 'Broken']);

    const label = [...host.querySelectorAll<HTMLElement>('.sidebar-nav-item-label')].find(
      (el) => el.textContent?.trim() === 'No folder'
    );
    expect(label?.parentElement?.querySelector('.sidebar-nav-count')?.textContent).toBe('2');
    label?.click();
    await nextTick();
    expect(selected).toEqual(['/']);
  });

  it('stays while selected after its last book moves', () => {
    expect(labels(mount({ selected: '/' }).host)).toContain('No folder');
  });
});

describe('FolderTree expansion', () => {
  const branch = (name: string) => ({
    name, path: name, children: [{ name: `${name} child`, path: `${name}/child`, children: [] }]
  });

  it('keeps a collapsed folder collapsed on reload and opens a new one', async () => {
    const props = shallowReactive<Record<string, unknown>>({ nodes: [branch('Fiction')], selected: 'Fiction' });
    const { host } = mount(props);
    expect(labels(host)).toContain('Fiction child');

    row(host, 'Fiction').querySelector<HTMLElement>('.tree-toggle')!.click();
    await nextTick();
    expect(labels(host)).not.toContain('Fiction child');

    props.nodes = [branch('Fiction'), branch('Essays')];
    await nextTick();
    expect(labels(host)).not.toContain('Fiction child');
    expect(labels(host)).toContain('Essays child');
  });
});

describe('FolderTree selected row', () => {
  const nested = [{
    name: 'A', path: 'A', children: [{
      name: 'B', path: 'A/B', children: [{ name: 'C', path: 'A/B/C', children: [] }]
    }]
  }];
  const settle = async () => {
    for (let i = 0; i < 4; i++) await nextTick();
  };

  it('is scrolled into view once its folder loads and on each new selection', async () => {
    const props = shallowReactive<Record<string, unknown>>({ nodes: [], selected: 'A/B/C' });
    mount(props);
    await settle();
    expect(revealed).toEqual([]);

    props.nodes = nested;
    await settle();
    expect(revealed).toEqual(['C']);

    props.nodes = structuredClone(nested);
    await settle();
    expect(revealed).toEqual(['C']);

    props.selected = 'A';
    await settle();
    expect(revealed).toEqual(['C', 'A']);
  });
});

describe('FolderTree Delete', () => {
  const tree = [
    { name: 'Parent', path: 'Parent', children: [{ name: 'Child', path: 'Parent/Child', children: [] }] },
    { name: 'Occupied', path: 'Occupied', children: [] },
    { name: 'Empty', path: 'Empty', children: [] }
  ];

  it.each([
    ['Parent', false],
    ['Occupied', false],
    ['Empty', true]
  ])('offers Delete on %s: %s', async (name, offered) => {
    books.value = [inFolder('Occupied')];
    const { host } = mount({ nodes: tree });
    expect((await openMenu(row(host, name))).includes('Delete')).toBe(offered);
  });
});
