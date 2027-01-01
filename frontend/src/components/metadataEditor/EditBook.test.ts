// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/library/components/FolderBreadcrumb.vue', () => ({
  default: { setup: () => () => h('nav') }
}));

import BookDetail from '@/features/library/components/BookDetail.vue';
import EditBook from './EditBook.vue';
import { setLocale, t } from '@/i18n';
import { useBookStore } from '@/composables/useBookStore';
import type { Book, BookUpdateRequest } from '@/types/book';

function book(comment: string, language?: string): Book {
  return { id: 'book-1', title: '書名', authors: [], tags: [], folders: [], comment, language };
}

interface Mounted {
  app: App;
  host: HTMLElement;
  submitted: BookUpdateRequest[];
  dirtyChanges: boolean[];
}

const mounted: Mounted[] = [];

function mount(
  comment: string,
  options: { embedded?: boolean; saving?: boolean; language?: string } = {}
): Mounted {
  const host = document.createElement('div');
  document.body.append(host);
  const submitted: BookUpdateRequest[] = [];
  const dirtyChanges: boolean[] = [];

  const app = createApp({
    setup: () => () =>
      h(EditBook, {
        book: book(comment, options.language),
        saving: options.saving ?? false,
        embedded: options.embedded,
        onSubmit: (payload: BookUpdateRequest) => submitted.push(payload),
        onDirtyChange: (dirty: boolean) => dirtyChanges.push(dirty)
      })
  });
  app.mount(host);

  const entry = { app, host, submitted, dirtyChanges };
  mounted.push(entry);
  return entry;
}

function mountDetail(comment: string): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);

  const app = createApp({ setup: () => () => h(BookDetail, { book: book(comment) }) });
  app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: defineComponent({ render: () => null }) }] }));
  app.mount(host);
  mounted.push({ app, host, submitted: [], dirtyChanges: [] });
  return host;
}

function commentField(host: HTMLElement): HTMLTextAreaElement {
  const textarea = host.querySelector<HTMLTextAreaElement>('.textarea');
  if (!textarea) throw new Error('the comment textarea is missing');
  return textarea;
}

function toggle(host: HTMLElement): HTMLButtonElement {
  const button = host.querySelector<HTMLButtonElement>('.comment-preview-toggle');
  if (!button) throw new Error('the preview toggle is missing');
  return button;
}

function previewOpen(host: HTMLElement): boolean {
  const panel = host.querySelector<HTMLElement>('.comment-preview');
  return Boolean(panel) && !panel!.hasAttribute('hidden') && panel!.children.length > 0;
}

async function type(host: HTMLElement, value: string): Promise<void> {
  const textarea = commentField(host);
  textarea.value = value;
  textarea.dispatchEvent(new Event('input'));
  await nextTick();
}

async function openPreview(host: HTMLElement): Promise<void> {
  toggle(host).click();
  // Reka UI 2.10.5 Presence awaits nextTick before entering its mounted state.
  await nextTick();
  await nextTick();
}

afterEach(() => {
  for (const entry of mounted.splice(0)) {
    entry.app.unmount();
    entry.host.remove();
  }
  setLocale('en');
});

describe('EditBook comment preview', () => {
  it('stays closed until it is asked for, and closes again', async () => {
    const { host } = mount('簡介');

    expect(previewOpen(host)).toBe(false);
    expect(toggle(host).getAttribute('aria-expanded')).toBe('false');

    await openPreview(host);
    expect(previewOpen(host)).toBe(true);
    expect(toggle(host).getAttribute('aria-expanded')).toBe('true');
    expect(toggle(host).getAttribute('aria-controls'))
      .toBe(host.querySelector('.comment-preview')?.id);

    await openPreview(host);
    expect(previewOpen(host)).toBe(false);
  });

  it('follows what is typed', async () => {
    const { host } = mount('');
    await openPreview(host);

    expect(host.querySelector('.comment-preview-empty')).not.toBeNull();

    await type(host, '**粗體**');
    expect(host.querySelector('.description-body strong')?.textContent).toBe('粗體');

    await type(host, '- 一\n- 二');
    expect(host.querySelectorAll('.description-body li').length).toBe(2);
  });

  it('produces exactly what the detail page renders from the same source', async () => {
    const source = '<p>EPUB 的段落</p>\n\n**粗體**\n\n- 項目一\n- 項目二\n\n> 引文';
    const { host } = mount(source);
    await openPreview(host);

    const preview = host.querySelector('.comment-preview .description-body');
    const detail = mountDetail(source).querySelector('.detail-card-notes .description-body');

    expect(preview?.innerHTML).toBe(detail?.innerHTML);
    expect(preview?.innerHTML).not.toBe('');
  });

  it('sanitizes the preview as the detail page would', async () => {
    const { host } = mount('前言<script>alert(1)</script><img src="x" onerror="alert(1)">結尾');
    await openPreview(host);

    const preview = host.querySelector('.comment-preview');
    expect(preview?.querySelector('script, img')).toBeNull();
    expect(preview?.querySelector('[onerror]')).toBeNull();
    expect(preview?.textContent).toContain('前言');
    expect(preview?.textContent).toContain('結尾');
    expect(preview?.textContent).not.toContain('alert(1)');
  });

  it('submits the source text, not the rendered preview', async () => {
    const source = '**粗體**與 <em>標籤</em>';
    const { host, submitted } = mount('');
    await openPreview(host);
    await type(host, source);

    host.querySelector<HTMLFormElement>('.edit-form')?.dispatchEvent(
      new Event('submit', { cancelable: true })
    );
    await nextTick();

    expect(submitted).toHaveLength(1);
    expect(submitted[0]?.comment).toBe(source);
  });
});

describe('EditBook dirty state', () => {
  it('starts clean, becomes dirty with input, and returns clean when the draft is restored', async () => {
    const { host, dirtyChanges } = mount('原始內容');
    expect(dirtyChanges).toEqual([false]);

    await type(host, '尚未儲存');
    expect(dirtyChanges.at(-1)).toBe(true);

    await type(host, '原始內容');
    expect(dirtyChanges.at(-1)).toBe(false);
  });
});

describe('EditBook embedded mode', () => {
  it('leaves the modal to provide the heading and locks the draft while saving', () => {
    const { host } = mount('', { embedded: true, saving: true });

    expect(host.querySelector('.edit-header')).toBeNull();
    expect(host.querySelector('.edit-panel-embedded')).not.toBeNull();
    expect(host.querySelector('.edit-panel')?.classList.contains('panel')).toBe(false);
    expect(host.querySelector('.edit-form')?.getAttribute('aria-busy')).toBe('true');
    expect(host.querySelector('.edit-form-fields')?.hasAttribute('inert')).toBe(true);
    expect(Array.from(host.querySelectorAll<HTMLButtonElement>('.form-actions .button'))
      .every((button) => button.disabled)).toBe(true);
  });
});

describe('EditBook language validation', () => {
  it('renders the invalid-tag error in the current locale and follows a switch', async () => {
    const { host, submitted } = mount('', { language: 'not a tag' });

    host.querySelector<HTMLFormElement>('.edit-form')?.dispatchEvent(
      new Event('submit', { cancelable: true })
    );
    await nextTick();

    expect(submitted).toHaveLength(0);
    expect(host.querySelector('.field-error')?.textContent).toBe(
      'That is not a valid language tag. Use a form like en, ja, zh-Hant or zh-TW.'
    );

    setLocale('zh-Hant');
    await nextTick();

    expect(host.querySelector('.field-error')?.textContent).toBe(
      '語言格式不正確，請使用 en、ja、zh-Hant、zh-TW 這類格式。'
    );
  });
});

describe('EditBook adult-content mark', () => {
  function mountBook(overrides: Partial<Book>): Mounted {
    const host = document.createElement('div');
    document.body.append(host);
    const submitted: BookUpdateRequest[] = [];
    const dirtyChanges: boolean[] = [];

    const app = createApp({
      setup: () => () =>
        h(EditBook, {
          book: { id: 'book-1', title: '書名', authors: [], tags: [], folders: [], ...overrides },
          saving: false,
          onSubmit: (payload: BookUpdateRequest) => submitted.push(payload),
          onDirtyChange: (dirty: boolean) => dirtyChanges.push(dirty)
        })
    });
    app.mount(host);

    const entry = { app, host, submitted, dirtyChanges };
    mounted.push(entry);
    return entry;
  }

  function nsfwSwitch(host: HTMLElement): HTMLButtonElement {
    const control = host.querySelector<HTMLButtonElement>('.nsfw-row [role="switch"]');
    if (!control) throw new Error('Missing NSFW switch');
    return control;
  }

  function submit(host: HTMLElement): void {
    host.querySelector<HTMLFormElement>('.edit-form')?.dispatchEvent(
      new Event('submit', { cancelable: true })
    );
  }

  it('submits the mark the switch was left on', async () => {
    setLocale('en');
    const { host, submitted } = mountBook({ nsfw: false });

    expect(nsfwSwitch(host).getAttribute('aria-checked')).toBe('false');
    nsfwSwitch(host).click();
    await nextTick();

    submit(host);
    await nextTick();

    expect(submitted[0].nsfw).toBe(true);
  });

  it('shows a folder-borne mark as on and read-only, naming the rule', async () => {
    setLocale('en');
    const withReason = mountBook({
      nsfw: false,
      nsfw_folder: { path: 'Fiction/Adult', reason: 'kept apart' }
    });

    const control = nsfwSwitch(withReason.host);
    expect(control.getAttribute('aria-checked')).toBe('true');
    expect(control.disabled).toBe(true);
    expect(withReason.host.querySelector('.nsfw-row .field-help')?.textContent)
      .toContain('kept apart');

    const noReason = mountBook({ nsfw: false, nsfw_folder: { path: 'Fiction/Adult' } });
    const help = noReason.host.querySelector('.nsfw-row .field-help')?.textContent ?? '';
    expect(help).toContain('Fiction/Adult');
    expect(help).not.toContain('undefined');
  });

  it("does not write a folder-borne mark into the book's own metadata", async () => {
    setLocale('en');
    const { host, submitted } = mountBook({
      nsfw: false,
      nsfw_folder: { path: 'Fiction/Adult' }
    });

    submit(host);
    await nextTick();

    expect(submitted[0].nsfw).toBe(false);
  });
});

describe('EditBook field widgets', () => {
  function input(el: HTMLInputElement | null | undefined, value: string): void {
    if (!el) throw new Error('missing input');
    el.value = value;
    el.dispatchEvent(new Event('input'));
  }

  function submit(host: HTMLElement): void {
    host.querySelector<HTMLFormElement>('.edit-form')?.dispatchEvent(
      new Event('submit', { cancelable: true })
    );
  }

  it('submits identifiers added, edited and removed through their rows', async () => {
    const { host, submitted, dirtyChanges } = mount('');
    const add = Array.from(host.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'Add identifier');
    add?.click();
    add?.click();
    await nextTick();

    const keys = host.querySelectorAll<HTMLInputElement>('.identifier-key');
    const values = host.querySelectorAll<HTMLInputElement>('.identifier-value');
    expect(keys).toHaveLength(2);
    input(keys[0], ' isbn ');
    input(values[0], '978-0');
    input(keys[1], 'asin');
    await nextTick();
    expect(dirtyChanges.at(-1)).toBe(true);

    host.querySelectorAll<HTMLButtonElement>('.identifier-remove')[1]?.click();
    await nextTick();
    expect(host.querySelectorAll('.identifier-row')).toHaveLength(1);

    submit(host);
    await nextTick();
    expect(submitted[0]?.identifiers).toEqual({ isbn: '978-0' });
  });

  it('submits the picked star rating and zero once cleared', async () => {
    const { host, submitted } = mount('');
    host.querySelectorAll<HTMLElement>('.star-indicator')[2]?.click();
    await nextTick();
    submit(host);
    await nextTick();
    expect(submitted[0]?.star).toBe(3);

    host.querySelector<HTMLButtonElement>('.clear-rating')?.click();
    await nextTick();
    submit(host);
    await nextTick();
    expect(submitted[1]?.star).toBe(0);
  });
});

describe('EditBook series', () => {
  function mountBook(overrides: Partial<Book>): Mounted {
    const host = document.createElement('div');
    document.body.append(host);
    const submitted: BookUpdateRequest[] = [];
    const dirtyChanges: boolean[] = [];

    const app = createApp({
      setup: () => () =>
        h(EditBook, {
          book: { id: 'book-1', title: '書名', authors: [], tags: [], folders: [], ...overrides },
          saving: false,
          onSubmit: (payload: BookUpdateRequest) => submitted.push(payload),
          onDirtyChange: (dirty: boolean) => dirtyChanges.push(dirty)
        })
    });
    app.mount(host);

    const entry = { app, host, submitted, dirtyChanges };
    mounted.push(entry);
    return entry;
  }

  function input(host: HTMLElement, selector: string): HTMLInputElement {
    const field = host.querySelector<HTMLInputElement>(selector);
    if (!field) throw new Error(`Missing ${selector}`);
    return field;
  }

  async function fill(host: HTMLElement, name: string, index: string): Promise<void> {
    for (const [selector, value] of [['.series-name', name], ['.series-index', index]] as const) {
      const field = input(host, selector);
      field.value = value;
      field.dispatchEvent(new Event('input'));
    }
    await nextTick();
  }

  async function submit(host: HTMLElement): Promise<void> {
    host.querySelector<HTMLFormElement>('.edit-form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await nextTick();
  }

  function seriesError(host: HTMLElement): string {
    return host.querySelector('.series-field .field-error')?.textContent?.trim() ?? '';
  }

  it('fills the fields from the book and leaves series out when they are untouched', async () => {
    setLocale('en');
    const { host, submitted } = mountBook({ series: { name: 'Saga', index: 2 } });

    expect(input(host, '.series-name').value).toBe('Saga');
    expect(input(host, '.series-index').value).toBe('2');

    await submit(host);

    expect(submitted).toHaveLength(1);
    expect('series' in submitted[0]).toBe(false);
  });

  it('submits a trimmed name and a fractional number', async () => {
    setLocale('en');
    const { host, submitted, dirtyChanges } = mountBook({});

    await fill(host, '  Saga ', '1.5');
    expect(dirtyChanges.at(-1)).toBe(true);
    await submit(host);

    expect(submitted[0].series).toEqual({ name: 'Saga', index: 1.5 });
  });

  it('submits null once the name and number are cleared', async () => {
    setLocale('en');
    const { host, submitted } = mountBook({ series: { name: 'Saga', index: 2 } });

    await fill(host, '', '');
    await submit(host);

    expect(submitted[0].series).toBeNull();
  });

  it('suggests each series already on the shelf once', () => {
    const { books } = useBookStore();
    const shelfBook = (id: string, series?: Book['series']): Book =>
      ({ id, title: id, authors: [], tags: [], folders: [], series });
    books.value = [
      shelfBook('a', { name: 'Saga', index: 2 }),
      shelfBook('b'),
      shelfBook('c', { name: 'Atlas', index: 1 }),
      shelfBook('d', { name: 'Saga', index: 1 })
    ];

    try {
      const { host } = mountBook({});
      const listId = input(host, '.series-name').getAttribute('list');
      const options = Array.from(host.querySelectorAll<HTMLOptionElement>(`datalist[id="${listId}"] option`));
      expect(options.map((option) => option.value)).toEqual(['Atlas', 'Saga']);
    } finally {
      books.value = [];
    }
  });

  it('refuses a number without a name, and a negative number', async () => {
    setLocale('en');
    const { host, submitted } = mountBook({});

    await fill(host, '', '3');
    await submit(host);
    expect(submitted).toHaveLength(0);
    expect(seriesError(host)).toBe('Enter a series name, or clear the number.');

    await fill(host, 'Saga', '-1');
    expect(seriesError(host)).toBe('');
    await submit(host);
    expect(submitted).toHaveLength(0);
    expect(seriesError(host)).toBe("Enter a number of 0 or more for this book's place in the series.");

    await fill(host, 'Saga', '');
    await submit(host);
    expect(submitted).toHaveLength(0);
  });
});

describe('EditBook changed fields', () => {
  const full: Book = {
    id: 'book-1',
    title: ' 書名 ',
    authors: ['Alice', 'Bob'],
    tags: ['one', 'two'],
    folders: [],
    language: 'zh-TW',
    comment: 'note\n',
    published_at: '2020-01-02',
    star: 3,
    nsfw: false,
    identifiers: { isbn: '1', asin: '2' },
    series: { name: 'Saga', index: 2 }
  };

  function mountForm(source: Book) {
    const host = document.createElement('div');
    document.body.append(host);
    const form = ref<InstanceType<typeof EditBook> | null>(null);
    const app = createApp({ setup: () => () => h(EditBook, { ref: form, book: source, saving: false }) });
    app.mount(host);
    mounted.push({ app, host, submitted: [], dirtyChanges: [] });

    const fill = (selector: string, value: string, index = 0) => {
      const field = host.querySelectorAll<HTMLInputElement>(selector)[index];
      if (!field) throw new Error(`Missing ${selector}`);
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    return { host, fill, readChanges: () => form.value?.readChanges() };
  }

  it('reports nothing for an untouched form, whatever the stored spelling', () => {
    expect(mountForm(full).readChanges()).toEqual({});
    expect(mountForm({ id: 'book-1', title: 'Bare', authors: [], tags: [], folders: [] }).readChanges()).toEqual({});
  });

  it('reports each edited scalar field alone', () => {
    const { fill, readChanges } = mountForm(full);
    fill('.input[type="text"]', 'New title');
    expect(readChanges()).toEqual({ title: 'New title' });
  });

  it('reports a changed series, and null once it is cleared', () => {
    const { fill, readChanges } = mountForm(full);
    fill('.series-index', '3');
    expect(readChanges()).toEqual({ series: { name: 'Saga', index: 3 } });

    fill('.series-name', '');
    fill('.series-index', '');
    expect(readChanges()).toEqual({ series: null });
  });

  it('compares identifiers by content, not by row order', () => {
    const { fill, readChanges } = mountForm(full);
    fill('.identifier-key', 'asin', 0);
    fill('.identifier-value', '2', 0);
    fill('.identifier-key', 'isbn', 1);
    fill('.identifier-value', '1', 1);
    expect(readChanges()).toEqual({});

    fill('.identifier-value', '9', 1);
    expect(readChanges()).toEqual({ identifiers: { asin: '2', isbn: '9' } });
  });

  it('reports the remaining tags once one is removed', async () => {
    const { host, readChanges } = mountForm(full);
    host.querySelector<HTMLButtonElement>('.tag-remove')?.click();
    await nextTick();
    expect(readChanges()).toEqual({ tags: ['two'] });
  });

  it('compares a custom language after normalizing it', () => {
    const { fill, readChanges } = mountForm(full);
    const selector = 'input[placeholder="' + t('language.book.customPlaceholder') + '"]';
    fill(selector, 'zh-hk');
    expect(readChanges()).toEqual({});

    fill(selector, 'fr');
    expect(readChanges()).toEqual({ language: 'fr' });
  });

  it('reports null while a field is invalid', () => {
    const { fill, readChanges } = mountForm(full);
    fill('.series-index', '-1');
    expect(readChanges()).toBeNull();
  });
});
