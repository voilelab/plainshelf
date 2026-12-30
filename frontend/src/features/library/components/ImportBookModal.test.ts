// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, reactive, type App } from 'vue';

const mocks = vi.hoisted(() => ({
  importBook: vi.fn(),
  importBookFromLocalPath: vi.fn(),
  mobileRuntime: false,
  filePickerMatchesByMime: false,
  getEpubImportStrategySetting: vi.fn()
}));

vi.mock('@/providers', () => ({ bookshelfWriter: () => mocks }));
vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => mocks }));
vi.mock('@/providers/runtime', async (load) => ({
  ...(await load<typeof import('@/providers/runtime')>()),
  isMobileRuntime: () => mocks.mobileRuntime
}));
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

const { ApiError, NetworkError } = await import('@/api/client');
const { setLocale } = await import('@/i18n');
const { default: ImportBookModal } = await import('./ImportBookModal.vue');

let app: App | null = null;
const onRead = vi.fn();

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await nextTick();
}

async function mount(droppedFiles: File[], localPaths: string[] = []): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.append(host);
  const state = reactive({ open: false });
  app = createApp({ setup: () => () => h(ImportBookModal, { open: state.open, droppedFiles, localPaths, onRead }) });
  app.mount(host);
  state.open = true;
  await flush();
  return host;
}

function file(name: string): File {
  return new File(['x'], name);
}

function submitButton(host: HTMLElement): HTMLButtonElement | null {
  return host.querySelector<HTMLButtonElement>('button[type="submit"]');
}

async function submitForm(host: HTMLElement): Promise<void> {
  host.querySelector<HTMLFormElement>('form.import-form')?.requestSubmit();
  await flush();
}

function actionLabels(host: HTMLElement): (string | undefined)[] {
  return [...host.querySelectorAll('.actions button')].map((button) => button.textContent?.trim());
}

function readingOf(host: HTMLElement, format: string): string {
  return host.querySelector(`[data-format="${format}"] [data-testid="reading-outcome"]`)?.textContent?.trim() ?? '';
}

beforeEach(() => {
  mocks.filePickerMatchesByMime = false;
  mocks.mobileRuntime = false;
  setLocale('en');
  onRead.mockReset();
  mocks.importBook.mockReset().mockResolvedValue({ id: 'book' });
  mocks.importBookFromLocalPath.mockReset().mockResolvedValue({ id: 'book' });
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

  it.each([
    ['en', 'Kept only', 'Cannot be read in PlainShelf, only downloaded'],
    ['zh-Hant', '只保存', '不能在 PlainShelf 閱讀，只能下載']
  ] as const)('says in %s before sending that some originals are only kept', async (locale, label, reading) => {
    setLocale(locale);
    const host = await mount([file('a.AZW3'), file('b.cbr'), file('c.kepub.epub'), file('d.zip')]);

    const group = host.querySelector('[data-format="file"]');
    expect(group?.querySelector('.format-badge')?.textContent).toBe(label);
    expect([...(group?.querySelectorAll('.file-name') ?? [])].map((name) => name.textContent)).toEqual(['a.AZW3', 'b.cbr']);
    expect(readingOf(host, 'file')).toBe(reading);
    expect(host.querySelector('[data-format="epub"] .file-name')?.textContent).toBe('c.kepub.epub');
    expect(host.querySelector('[data-format="other"] .file-name')?.textContent).toBe('d.zip');
    expect(mocks.importBook).not.toHaveBeenCalled();
  });

  it('converts FB2 without offering comic pages', async () => {
    mocks.getEpubImportStrategySetting.mockResolvedValue({ preset: 'plain', include_description: true });
    const host = await mount([file('a.fb2'), file('b.FB2.zip'), file('c.fbz')]);
    expect(host.querySelectorAll('[data-format="fb2"] .file-name')).toHaveLength(3);
    expect(readingOf(host, 'fb2')).toBe('Plain text');
    const options = [...host.querySelectorAll<HTMLOptionElement>('[data-testid="epub-advanced"] option')];
    expect(options.map((option) => option.value)).toEqual(['markdown', 'plain']);
  });

  it('says after the import that a damaged FB2 was only kept', async () => {
    mocks.importBook.mockResolvedValue({ id: 'book', format: 'file' });
    const host = await mount([file('a.fb2')]);
    host.querySelector<HTMLFormElement>('form.import-form')?.requestSubmit();
    await flush();
    expect(host.querySelector('[data-testid="import-notice"]')?.textContent).toContain('a.fb2');
  });

  it('lists the kept-only types in the file picker', async () => {
    const accept = (await mount([])).querySelector('input')?.accept.split(',');
    expect(accept).toEqual(expect.arrayContaining(['.txt', '.mobi', '.kfx', '.fb2.zip', '.zip', '.kepub', '.cbr', '.djvu', '.docx']));
  });

  it.each([true, false])('shows unknown types only where the picker matches by MIME: %s', async (byMime) => {
    mocks.filePickerMatchesByMime = byMime;
    const accept = (await mount([])).querySelector('input')?.accept.split(',');
    expect(accept?.includes('application/octet-stream')).toBe(byMime);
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

describe('ImportBookModal desktop paths', () => {
  it('imports readable files at once', async () => {
    await mount([], ['/books/a.txt']);
    expect(mocks.importBookFromLocalPath).toHaveBeenCalledTimes(1);
  });

  it('waits for Import when a file can only be kept', async () => {
    const host = await mount([], ['/books/a.txt', '/books/b.mobi']);
    expect(mocks.importBookFromLocalPath).not.toHaveBeenCalled();
    expect(readingOf(host, 'file')).toContain('Cannot be read');

    host.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await flush();
    expect(mocks.importBookFromLocalPath.mock.calls.map(([path]) => path)).toEqual(['/books/a.txt', '/books/b.mobi']);
  });

  it('drops the waiting paths once other files are chosen', async () => {
    const host = await mount([], ['/books/b.mobi']);
    const input = host.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('the file input is missing');
    Object.defineProperty(input, 'files', { value: [file('c.txt')] });
    input.dispatchEvent(new Event('change'));
    await nextTick();

    host.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await flush();
    expect(mocks.importBookFromLocalPath).not.toHaveBeenCalled();
    expect(mocks.importBook.mock.calls.map(([payload]) => payload.file.name)).toEqual(['c.txt']);
  });
});

describe('ImportBookModal description', () => {
  it.each([[false, true], [true, false]])('on mobile %s mentions drag-and-drop: %s', async (mobile, mentioned) => {
    mocks.mobileRuntime = mobile;
    const host = await mount([]);
    expect(host.querySelector('.meta')?.textContent?.includes('drag-and-drop')).toBe(mentioned);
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
});

describe('ImportBookModal unsupported files', () => {
  it.each([
    ['en', 'Not supported, will not be imported', 'Supported types: .epub'],
    ['zh-Hant', '不支援，不會匯入', '支援的格式：.epub']
  ] as const)('marks them in %s and cannot send them alone', async (locale, title, supported) => {
    setLocale(locale);
    const host = await mount([file('photo.bin')]);
    const group = host.querySelector('[data-format="other"]');
    expect(group?.querySelector('.format-badge')?.textContent).toBe(title);
    expect(group?.textContent).toContain(supported);
    expect(submitButton(host)?.disabled).toBe(true);

    await submitForm(host);
    expect(mocks.importBook).not.toHaveBeenCalled();
  });

  it('imports only the supported files and names the skipped ones', async () => {
    const host = await mount([file('a.txt'), file('b.zip'), file('c.bin')]);
    expect(submitButton(host)?.disabled).toBe(false);

    await submitForm(host);
    expect(mocks.importBook.mock.calls.map(([payload]) => payload.file.name)).toEqual(['a.txt']);
    expect(host.querySelector('.success')?.textContent).toBe('Imported 1 book.');
    expect(host.querySelector('[data-testid="import-notice"]')?.textContent).toBe('Skipped 2 unsupported files: b.zip, c.bin');
    expect(actionLabels(host)).toEqual(['Done', 'Start reading']);
  });

  it('waits for Import when a desktop path is unsupported', async () => {
    const host = await mount([], ['/books/a.txt', '/books/b.zip']);
    expect(mocks.importBookFromLocalPath).not.toHaveBeenCalled();

    submitButton(host)?.click();
    await flush();
    expect(mocks.importBookFromLocalPath.mock.calls.map(([path]) => path)).toEqual(['/books/a.txt']);
  });
});

describe('ImportBookModal start reading', () => {
  it('opens the only imported book', async () => {
    mocks.importBook.mockResolvedValue({ id: 'solo', format: 'txt' });
    const host = await mount([file('a.txt')]);
    await submitForm(host);
    expect(actionLabels(host)).toEqual(['Done', 'Start reading']);

    host.querySelector<HTMLButtonElement>('.actions .primary')?.click();
    expect(onRead).toHaveBeenCalledExactlyOnceWith('solo');
  });

  it.each([
    [['a.txt', 'b.txt'], 'txt'],
    [['a.mobi'], undefined],
    [['a.fb2'], 'file']
  ])('offers only Done after %j imported as %s', async (names, format) => {
    mocks.importBook.mockResolvedValue({ id: 'book', format });
    const host = await mount(names.map(file));
    await submitForm(host);
    expect(actionLabels(host)).toEqual(['Done']);
  });
});

describe('ImportBookModal failure reasons', () => {
  const raw = 'failed to import epub: github.com/voilelab/plainshelf/internal/epub.openPackage: not a valid zip file';

  async function failureText(name: string, err: unknown): Promise<string> {
    mocks.importBook.mockRejectedValue(err);
    const host = await mount([file(name)]);
    host.querySelector<HTMLFormElement>('form.import-form')?.requestSubmit();
    await flush();
    expect(host.textContent).not.toContain('github.com');
    return host.querySelector('.file-error')?.textContent ?? '';
  }

  it.each([
    ['en', 'a.epub', 'IMPORT_FILE_DAMAGED', {}, 'damaged or is not a valid EPUB file. Download'],
    ['zh-Hant', 'a.epub', 'IMPORT_FILE_DAMAGED', {}, '檔案損壞或不是有效的 EPUB。請重新下載'],
    ['en', 'a.cbz', 'IMPORT_FILE_DAMAGED', {}, 'valid CBZ'],
    ['zh-Hant', 'a.pdf', 'IMPORT_FILE_DAMAGED', {}, '有效的 PDF'],
    ['en', 'a.txt', 'IMPORT_FILE_TOO_LARGE', { limit_mb: '100' }, 'over the 100 MB'],
    ['zh-Hant', 'a.txt', 'IMPORT_FILE_TOO_LARGE', { limit_mb: '100' }, '超過 100 MB'],
    ['en', 'a.txt', 'IMPORT_UNSUPPORTED_ENCODING', { encoding: 'SHIFT_JIS' }, '(SHIFT_JIS)'],
    ['zh-Hant', 'a.txt', 'IMPORT_UNSUPPORTED_ENCODING', { encoding: 'SHIFT_JIS' }, '（SHIFT_JIS）'],
    ['en', 'a.cbz', 'IMPORT_CONTENT_TOO_LARGE', {}, 'more pages or data'],
    ['zh-Hant', 'a.epub', 'IMPORT_NOT_COMIC', {}, '無法轉成漫畫頁面'],
    ['zh-Hant', 'a.epub', 'IMPORT_UNSUPPORTED_TYPE', {}, '支援的類型：.epub']
  ] as const)('says in %s why %s failed with %s', async (locale, name, code, params, want) => {
    setLocale(locale);
    expect(await failureText(name, new ApiError(raw, { status: 400, code, params }))).toContain(want);
  });

  it.each([
    ['en', 'This file could not be imported. Please try again.'],
    ['zh-Hant', '無法匯入這個檔案，請再試一次。']
  ] as const)('hides an unrecognised error in %s', async (locale, want) => {
    setLocale(locale);
    expect(await failureText('a.epub', new ApiError(raw, { status: 500 }))).toBe(want);
  });

  it('says the shelf cannot be reached when the request never arrived', async () => {
    expect(await failureText('a.epub', new NetworkError(new Error('Failed to fetch')))).toContain('Cannot reach');
  });

  it('explains a desktop failure by its code', async () => {
    mocks.importBookFromLocalPath.mockResolvedValue({ error: raw, code: 'IMPORT_FILE_DAMAGED' });
    const host = await mount([], ['/books/a.epub']);
    expect(host.querySelector('.file-error')?.textContent).toContain('not a valid EPUB file');
  });
});
