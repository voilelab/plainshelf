// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, reactive, type App } from 'vue';

const mocks = vi.hoisted(() => ({
  importBook: vi.fn(),
  getEpubImportStrategySetting: vi.fn()
}));

vi.mock('@/providers', () => ({ bookshelfWriter: () => mocks }));
vi.mock('@/api/settings', () => ({ getEpubImportStrategySetting: mocks.getEpubImportStrategySetting }));
vi.mock('@/composables/useBookStore', () => ({ useBookStore: () => ({ fetchBooks: vi.fn() }) }));
vi.mock('@/composables/useFolderStore', () => ({ useFolderStore: () => ({ fetchFolders: vi.fn() }) }));
vi.mock('@/composables/useShelvesStore', async () => {
  const { ref } = await import('vue');
  return { useShelvesStore: () => ({ selectedShelf: ref({ id: 'novels', name: 'My novels' }) }) };
});
vi.mock('@/components/BaseDialog.vue', async () => {
  const { defineComponent, h: render } = await import('vue');
  return {
    default: defineComponent({
      props: { open: Boolean },
      setup: (props, { slots }) => () => (props.open ? render('div', slots.default?.()) : null)
    })
  };
});

const { setLocale } = await import('@/i18n');
const { default: ImportBookModal } = await import('./ImportBookModal.vue');

let app: App | null = null;

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await nextTick();
}

async function mount(droppedFiles: File[]): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.append(host);
  const state = reactive({ open: false });
  app = createApp({ setup: () => () => h(ImportBookModal, { open: state.open, droppedFiles }) });
  app.mount(host);
  state.open = true;
  await flush();
  return host;
}

function file(name: string): File {
  return new File(['x'], name);
}

function readingOf(host: HTMLElement, format: string): string {
  return host.querySelector(`[data-format="${format}"] [data-testid="reading-outcome"]`)?.textContent?.trim() ?? '';
}

beforeEach(() => {
  setLocale('en');
  mocks.importBook.mockReset().mockResolvedValue({ id: 'book' });
  mocks.getEpubImportStrategySetting.mockReset().mockResolvedValue({ preset: 'images', include_description: true });
});

afterEach(() => {
  app?.unmount();
  app = null;
  document.body.innerHTML = '';
});

describe('ImportBookModal format groups', () => {
  it('groups mixed files by format and states what each keeps without asking', async () => {
    const host = await mount([file('b.txt'), file('Novel.epub'), file('Paper.pdf'), file('Vol 1.cbz'), file('a.txt')]);

    const formats = [...host.querySelectorAll<HTMLElement>('.format-group')].map((group) => group.dataset.format);
    expect(formats).toEqual(['epub', 'pdf', 'cbz', 'txt']);
    expect(host.querySelector('[data-format="txt"]')?.textContent).toContain('2 files');
    expect(readingOf(host, 'pdf')).toBe('Read directly');
    expect(readingOf(host, 'cbz')).toBe('Comic pages');
    expect(readingOf(host, 'epub')).toBe('Comic pages, or Markdown when it has none');
    expect(host.querySelector<HTMLDetailsElement>('[data-testid="epub-advanced"]')?.open).toBe(false);
  });

  it('shows no EPUB choice without an EPUB', async () => {
    const host = await mount([file('a.txt'), file('Paper.pdf')]);
    expect(host.querySelector('[data-testid="epub-advanced"]')).toBeNull();
  });

  it('sends the advanced EPUB choice for this import only', async () => {
    const host = await mount([file('Novel.epub'), file('a.txt')]);

    const select = host.querySelector<HTMLSelectElement>('[data-testid="epub-advanced"] select');
    if (!select) throw new Error('the advanced choice is missing');
    select.value = 'plain';
    select.dispatchEvent(new Event('change'));
    await nextTick();
    expect(readingOf(host, 'epub')).toBe('Plain text');

    host.querySelector<HTMLFormElement>('form.import-form')?.requestSubmit();
    await flush();

    const epubCall = mocks.importBook.mock.calls.find(([payload]) => payload.file.name === 'Novel.epub');
    expect(epubCall?.[0].strategy).toEqual({ preset: 'plain', include_description: true });
    const textCall = mocks.importBook.mock.calls.find(([payload]) => payload.file.name === 'a.txt');
    expect(textCall?.[0].strategy).toBeUndefined();
  });

  it('leaves an EPUB to the configured default when nothing is chosen', async () => {
    const host = await mount([file('Novel.epub')]);
    host.querySelector<HTMLFormElement>('form.import-form')?.requestSubmit();
    await flush();
    expect(mocks.importBook).toHaveBeenCalledWith(expect.objectContaining({ strategy: undefined }));
  });
});

describe('ImportBookModal submit', () => {
  it('names the shelf the books go to', async () => {
    const host = await mount([file('a.txt')]);
    expect(host.querySelector('[data-testid="import-target-shelf"]')?.textContent).toContain('My novels');
  });

  it('offers a retry that skips the imported files', async () => {
    mocks.importBook.mockResolvedValueOnce({ id: 'a' }).mockRejectedValueOnce(new Error('boom'));
    const host = await mount([file('a.txt'), file('b.txt')]);
    const submit = () => host.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(submit()?.textContent?.trim()).toBe('Import');

    submit()?.click();
    await flush();
    expect(submit()?.textContent?.trim()).toBe('Retry unfinished files');

    submit()?.click();
    await flush();
    expect(mocks.importBook.mock.calls.map(([payload]) => payload.file.name)).toEqual(['a.txt', 'b.txt', 'b.txt']);
  });

  it.each([[['a.txt', 'b.mobi']], [['b.mobi']]])('offers only Done once %j leaves unsupported files', async (names) => {
    const host = await mount(names.map(file));
    const form = host.querySelector<HTMLFormElement>('form.import-form');
    form?.requestSubmit();
    await flush();

    expect(host.querySelector('button[type="submit"]')).toBeNull();
    expect(host.querySelector('.actions')?.textContent?.trim()).toBe('Done');
    expect(host.querySelector('.file-error')).not.toBeNull();

    form?.requestSubmit();
    await flush();
    expect(mocks.importBook).toHaveBeenCalledTimes(names.length - 1);
  });
});
