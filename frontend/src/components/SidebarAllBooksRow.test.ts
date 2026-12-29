// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';
import SidebarAllBooksRow from './SidebarAllBooksRow.vue';

vi.mock('@/composables/useBookStore', () => ({
  useBookStore: () => ({ books: ref([{ id: 'a' }, { id: 'b' }]) })
}));

const onMoveBook = vi.fn();
const onMoveFolder = vi.fn();

function render(props: Record<string, unknown> = {}): HTMLElement {
  return mount(SidebarAllBooksRow, {
    props: { active: false, readOnly: false, onMoveBook, onMoveFolder, ...props }
  }).host.querySelector<HTMLElement>('.sidebar-nav-item')!;
}

async function dragEvent(row: HTMLElement, type: string, data: Record<string, string>): Promise<void> {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { getData: (mime: string) => data[mime] ?? '' } });
  row.dispatchEvent(event);
  await nextTick();
}

beforeEach(() => {
  setLocale('en');
  vi.clearAllMocks();
});

describe('SidebarAllBooksRow', () => {
  it('counts every book and reports a click', () => {
    const onSelect = vi.fn();
    const row = render({ active: true, onSelect });

    expect(row.querySelector('.sidebar-nav-count')?.textContent).toBe('2');
    expect(row.classList.contains('active')).toBe(true);
    row.querySelector('button')!.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('marks itself during a drag and moves dropped books to the root', async () => {
    const row = render();
    await dragEvent(row, 'dragenter', {});
    expect(row.classList.contains('sidebar-drop-target')).toBe(true);

    await dragEvent(row, 'drop', { 'application/x-plainshelf-book-ids': '["a","b","a"]' });
    expect(onMoveBook).toHaveBeenCalledWith({ bookIds: ['a', 'b'], targetFolder: '/', batch: true });
    expect(row.classList.contains('sidebar-drop-target')).toBe(false);

    await dragEvent(row, 'drop', { 'application/x-plainshelf-book-id': 'a' });
    expect(onMoveBook).toHaveBeenLastCalledWith({ bookIds: ['a'], targetFolder: '/', batch: false });
  });

  it('moves a dropped folder to the root', async () => {
    await dragEvent(render(), 'drop', { 'application/x-plainshelf-folder-path': 'a/b' });

    expect(onMoveFolder).toHaveBeenCalledWith({ folderPath: 'a/b', targetFolder: '/' });
  });

  it('ignores a drop on a read-only shelf', async () => {
    await dragEvent(render({ readOnly: true }), 'drop', { 'application/x-plainshelf-book-id': 'a' });

    expect(onMoveBook).not.toHaveBeenCalled();
  });
});
