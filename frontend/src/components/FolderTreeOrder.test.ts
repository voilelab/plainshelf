// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { mount } from '../../testing/mount';
import { setLocale } from '@/i18n';
import FolderTree from './FolderTree.vue';

const reorder = vi.fn();
vi.mock('@/composables/useBookStore', () => ({
  useBookStore: () => ({ books: ref([]) })
}));
const nodes = [
  { path: 'a', name: 'a', children: [] },
  { path: 'b', name: 'b', children: [] },
  { path: 'c', name: 'c', children: [] }
];
const ROW_HEIGHT = 40;
const settle = async () => {
  for (let i = 0; i < 8; i++) await nextTick();
};
function row(host: HTMLElement, path: string): HTMLElement {
  const element = host.querySelectorAll<HTMLElement>('.folder-node')[
    nodes.findIndex((node) => node.path === path)
  ]!;
  element.getBoundingClientRect = () => ({ top: 0, height: ROW_HEIGHT }) as DOMRect;
  return element;
}
function dragEvent(type: string, source: string, offsetY: number): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clientY', { value: offsetY });
  Object.defineProperty(event, 'dataTransfer', {
    value: {
      getData: (mime: string) =>
        mime === 'application/x-plainshelf-folder-path' ? source : '',
      setData: () => undefined
    }
  });
  return event;
}
function drop(host: HTMLElement, source: string, target: string, offsetY: number) {
  row(host, target).dispatchEvent(dragEvent('drop', source, offsetY));
}
async function chooseMenuItem(host: HTMLElement, path: string, label: string) {
  row(host, path).dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 })
  );
  await settle();
  const item = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (element) => element.textContent?.trim() === label
  );
  if (!item) throw new Error(`no menu item ${label}`);
  item.click();
  await settle();
}
describe('folder drop zones', () => {
  beforeEach(() => {
    setLocale('en');
    vi.clearAllMocks();
  });
  it('sorts before a sibling dropped on its top edge', async () => {
    const move = vi.fn();
    const { host } = mount(FolderTree, { props: { nodes, selected: undefined, onReorderFolder: reorder, onMoveFolder: move } });
    drop(host, 'c', 'a', 2);
    await settle();
    expect(reorder).toHaveBeenCalledExactlyOnceWith({
      siblings: ['a', 'b', 'c'], source: 'c', target: 'a', placement: 'before'
    });
    expect(move).not.toHaveBeenCalled();
  });
  it('sorts after a sibling dropped on its bottom edge', async () => {
    const { host } = mount(FolderTree, { props: { nodes, selected: undefined, onReorderFolder: reorder } });
    drop(host, 'a', 'c', ROW_HEIGHT - 2);
    await settle();
    expect(reorder).toHaveBeenCalledExactlyOnceWith({
      siblings: ['a', 'b', 'c'], source: 'a', target: 'c', placement: 'after'
    });
  });
  it('moves into a folder dropped on its middle', async () => {
    const move = vi.fn();
    const { host } = mount(FolderTree, { props: { nodes, selected: undefined, onReorderFolder: reorder, onMoveFolder: move } });
    drop(host, 'c', 'a', ROW_HEIGHT / 2);
    await settle();
    expect(move).toHaveBeenCalledWith({ folderPath: 'c', targetFolder: 'a' });
    expect(reorder).not.toHaveBeenCalled();
  });
  it('moves a non-sibling into the folder even on an edge', async () => {
    const move = vi.fn();
    const { host } = mount(FolderTree, { props: { nodes, selected: undefined, onReorderFolder: reorder, onMoveFolder: move } });
    drop(host, 'x/b', 'a', 2);
    await settle();
    expect(move).toHaveBeenCalledWith({ folderPath: 'x/b', targetFolder: 'a' });
    expect(reorder).not.toHaveBeenCalled();
  });
  it('draws an insertion line only for a sibling drag over an edge', async () => {
    const { host } = mount(FolderTree, { props: { nodes, selected: undefined, onReorderFolder: reorder } });
    row(host, 'c').dispatchEvent(dragEvent('dragstart', 'c', 0));
    row(host, 'a').dispatchEvent(dragEvent('dragover', 'c', 2));
    await settle();
    expect(row(host, 'a').classList).toContain('drop-before');
    row(host, 'a').dispatchEvent(dragEvent('dragover', 'c', ROW_HEIGHT / 2));
    await settle();
    expect(row(host, 'a').classList).toContain('sidebar-drop-target');
    expect(row(host, 'a').classList).not.toContain('drop-before');
  });
  it('asks for one step up from the menu', async () => {
    const { host } = mount(FolderTree, { props: { nodes, selected: undefined, onReorderFolder: reorder } });
    await chooseMenuItem(host, 'b', 'Move up');
    expect(reorder).toHaveBeenCalledExactlyOnceWith({
      siblings: ['a', 'b', 'c'], source: 'b', target: 'a', placement: 'before'
    });
  });
  it('ignores a drop while an order is being saved', async () => {
    const { host } = mount(FolderTree, {
      props: { nodes, selected: undefined, onReorderFolder: reorder, savingOrder: true }
    });
    drop(host, 'c', 'a', 2);
    await settle();
    expect(reorder).not.toHaveBeenCalled();
  });
  it('shows the order error it is given', () => {
    const { host } = mount(FolderTree, { props: { nodes, selected: undefined, orderError: 'Could not save' } });
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Could not save');
  });
  it('has no sorting menu or writes on read-only shelves', async () => {
    const { host } = mount(FolderTree, { props: { nodes, selected: undefined, onReorderFolder: reorder, readOnly: true } });
    drop(host, 'c', 'a', 2);
    await settle();
    expect(reorder).not.toHaveBeenCalled();
    row(host, 'b').dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 })
    );
    await settle();
    const labels = [...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim());
    expect(labels).not.toContain('Move up');
  });
});
