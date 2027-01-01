// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '@/types/book';

const mocks = vi.hoisted(() => ({
  route: { params: { id: 'book-1' }, query: {} as Record<string, string> },
  routerPush: vi.fn(),
  fetchDetail: vi.fn(),
  dismissActionError: vi.fn(),
  actionError: null as any,
  ensureShelvesLoaded: vi.fn(),
  goBack: vi.fn(),
  cancelMetadataLeave: vi.fn(),
  confirmMetadataLeave: vi.fn(),
  deleteSourceComment: vi.fn(),
  requestTransfer: vi.fn(),
  writesEnabled: null as any,
  outgoingCopyEnabled: null as any,
  transferDestinations: null as any,
  detailBook: null as any,
  savedBook: null as any,
  currentSource: null as any,
  sources: null as any,
  progress: null as any,
  goRead: vi.fn(),
  saveReadProgress: vi.fn(),
  platform: {} as Record<string, unknown>,
  offline: null as any,
  startDownload: vi.fn(),
  guardDirty: null as any,
  guardConfirmation: null as any
}));

vi.mock('vue-router', async () => {
  const { reactive } = await import('vue');
  mocks.route = reactive(mocks.route);
  return {
    useRoute: () => mocks.route,
    useRouter: () => ({ push: mocks.routerPush })
  };
});

vi.mock('reka-ui', async () => {
  const { defineComponent, h } = await import('vue');
  const passthrough = (name: string, tag = 'div') => defineComponent({
    name,
    setup(_, { slots }) {
      return () => h(tag, slots.default?.());
    }
  });
  return {
    DropdownMenuRoot: passthrough('DropdownMenuRoot'),
    DropdownMenuTrigger: passthrough('DropdownMenuTrigger', 'button'),
    DropdownMenuPortal: passthrough('DropdownMenuPortal'),
    DropdownMenuContent: passthrough('DropdownMenuContent'),
    DropdownMenuSeparator: passthrough('DropdownMenuSeparator'),
    DropdownMenuItem: defineComponent({
      name: 'DropdownMenuItem',
      emits: ['select'],
      setup(_, { emit, slots }) {
        return () => h('button', { type: 'button', onClick: () => emit('select') }, slots.default?.());
      }
    })
  };
});

vi.mock('@/features/library/composables/useBookDetail', async () => {
  const { ref } = await import('vue');
  mocks.detailBook = ref<Book | null>(null);
  mocks.currentSource = ref(null);
  mocks.sources = ref([]);
  mocks.progress = ref({ char_offset: 25, percent: 25 });
  return {
    useBookDetail: () => ({
      book: mocks.detailBook,
      progress: mocks.progress,
      progressContentLength: ref(null),
      currentSource: mocks.currentSource,
      sources: mocks.sources,
      chapters: ref([{ index: 0, title: 'One' }]),
      loading: ref(false),
      error: ref(''),
      fetchDetail: mocks.fetchDetail
    })
  };
});

vi.mock('@/composables/useWriteAccess', async () => {
  const { ref } = await import('vue');
  mocks.writesEnabled = ref(true);
  mocks.outgoingCopyEnabled = ref(true);
  return {
    useWriteAccess: () => ({
      writesEnabled: mocks.writesEnabled,
      outgoingCopyEnabled: mocks.outgoingCopyEnabled
    })
  };
});

vi.mock('@/composables/useSafeBackNavigation', () => ({
  useSafeBackNavigation: () => ({ goBack: mocks.goBack })
}));

vi.mock('@/composables/useUnsavedChangesGuard', async () => {
  const { ref } = await import('vue');
  mocks.guardConfirmation = ref(false);
  return {
    useUnsavedChangesGuard: (dirty: unknown) => {
      mocks.guardDirty = dirty;
      return {
        showDiscardConfirmation: mocks.guardConfirmation,
        cancelLeave: mocks.cancelMetadataLeave,
        confirmLeave: mocks.confirmMetadataLeave
      };
    }
  };
});

vi.mock('@/composables/useBookActions', async () => {
  const { ref } = await import('vue');
  const empty = () => {};
  mocks.actionError = ref('');
  return {
    useBookActions: () => ({
      downloading: ref(false),
      actionError: mocks.actionError,
      deleteTarget: ref(null),
      deleting: ref(false),
      moveTarget: ref(null),
      moving: ref(false),
      moveFolderOptions: ref([]),
      copyTarget: ref(null),
      copying: ref(false),
      copyFolderOptions: ref([]),
      transferTarget: ref(null),
      transferMode: ref(null),
      transferStatus: ref(''),
      transferPercentage: ref(0),
      transferError: ref(''),
      transferStarted: ref(false),
      transferring: ref(false),
      transferFinished: ref(false),
      requestTransfer: mocks.requestTransfer,
      cancelTransfer: empty,
      submitTransfer: empty,
      canOpenBookFolder: ref(false),
      goRead: mocks.goRead,
      openBookFolder: empty,
      downloadBook: empty,
      downloadSource: empty,
      downloadBookPackage: empty,
      requestMove: empty,
      cancelMove: empty,
      submitMove: empty,
      requestCopy: empty,
      cancelCopy: empty,
      submitCopy: empty,
      requestDelete: empty,
      cancelDelete: empty,
      confirmDelete: empty,
      dismissActionError: mocks.dismissActionError
    })
  };
});

vi.mock('@/composables/useShelvesStore', async () => {
  const { ref } = await import('vue');
  mocks.transferDestinations = ref([]);
  return {
    useShelvesStore: () => ({
      shelves: ref([]),
      selectedShelfID: ref('shelf-1'),
      selectedShelf: ref(null),
      transferDestinationShelves: mocks.transferDestinations,
      ensureShelvesLoaded: mocks.ensureShelvesLoaded
    })
  };
});

vi.mock('@/features/library/composables/useOfflineDownload', async () => {
  const { ref } = await import('vue');
  mocks.offline = {
    state: ref('not_downloaded'),
    error: ref(''),
    checked: ref(true),
    supported: ref(false)
  };
  return {
    useOfflineDownload: () => ({
      ...mocks.offline,
      refresh: vi.fn(),
      download: mocks.startDownload,
      remove: vi.fn()
    })
  };
});

vi.mock('@/composables/useDocumentTitle', () => ({ useDocumentTitle: vi.fn() }));
vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => mocks.platform }));
vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({ saveReadProgress: mocks.saveReadProgress }),
  bookshelfWriter: () => ({
    refreshSourceMeta: vi.fn(),
    deleteSourceComment: mocks.deleteSourceComment
  })
}));

vi.mock('@/components/metadataEditor/MetaEditorModal.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'MetaEditorModalStub',
      props: { open: Boolean, bookId: String },
      emits: ['close', 'saved', 'dirty-change'],
      setup(props, { emit }) {
        return () => props.open
          ? h('div', { class: 'metadata-modal-stub', 'data-book-id': props.bookId }, [
              h('button', {
                class: 'metadata-close',
                onClick: () => {
                  emit('dirty-change', false);
                  emit('close');
                }
              }, 'close'),
              h('button', {
                class: 'metadata-dirty',
                onClick: () => emit('dirty-change', true)
              }, 'dirty'),
              h('button', {
                class: 'metadata-save',
                onClick: () => {
                  emit('dirty-change', false);
                  emit('saved', mocks.savedBook);
                  emit('close');
                }
              }, 'save')
            ])
          : null;
      }
    })
  };
});

vi.mock('@/features/library/components/BookDetail.vue', async () => {
  const { defineComponent, h, ref } = await import('vue');
  return {
    default: defineComponent({
      name: 'BookDetailStub',
      props: { book: { type: Object, required: true } },
      emits: ['removeImportNote'],
      setup(props, { slots, emit }) {
        const expanded = ref(false);
        return () => h('div', { class: 'book-detail-stub' }, [
          h('output', { class: 'book-json' }, JSON.stringify(props.book)),
          h('button', { class: 'expand-chapters', onClick: () => { expanded.value = true; } }, 'expand'),
          h('button', { class: 'remove-import-note', onClick: () => emit('removeImportNote') }, 'remove note'),
          h('span', { class: 'chapter-state' }, expanded.value ? 'expanded' : 'collapsed'),
          slots.reading?.()
        ]);
      }
    })
  };
});

vi.mock('@/features/library/components/BookCover.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { default: defineComponent({ setup: () => () => h('div') }) };
});
vi.mock('@/components/DeleteModal.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { default: defineComponent({ setup: () => () => h('div') }) };
});
vi.mock('@/components/ConfirmModal.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      props: { open: Boolean, title: String },
      emits: ['cancel', 'confirm'],
      setup(props, { emit }) {
        return () => props.open
          ? h('div', { class: 'route-discard-confirmation', 'data-modal-title': props.title }, [
              h('button', { onClick: () => emit('cancel') }, 'cancel'),
              h('button', { onClick: () => emit('confirm') }, 'confirm')
            ])
          : null;
      }
    })
  };
});
vi.mock('@/features/library/components/MoveBooksModal.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { default: defineComponent({ setup: () => () => h('div') }) };
});
vi.mock('@/features/library/components/TransferBookModal.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { default: defineComponent({ setup: () => () => h('div') }) };
});
vi.mock('@/components/ProgressBar.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { default: defineComponent({ setup: () => () => h('div') }) };
});

import { useEpubOpenPreference, usePdfOpenPreference } from '@/composables/useFileOpenPreferences';
import { setLocale } from '@/i18n';
import BookDetailPage from './BookDetailPage.vue';

let mounted: { app: App; host: HTMLElement } | null = null;

function originalBook(): Book {
  return {
    id: 'book-1',
    title: 'Original title',
    authors: ['Old Author'],
    tags: ['old-tag'],
    language: 'en',
    comment: 'Old note',
    star: 1,
    identifiers: { isbn: 'old' },
    folders: ['fiction']
  };
}

function mountPage(): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp(defineComponent({ setup: () => () => h(BookDetailPage) }));
  app.mount(host);
  mounted = { app, host };
  return host;
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await nextTick();
}

function editMetadataButton(host: HTMLElement): HTMLButtonElement | undefined {
  return [...host.querySelectorAll<HTMLButtonElement>('.primary-actions > button')]
    .find((button) => button.textContent?.trim() === 'Edit');
}

beforeEach(() => {
  setLocale('en');
  mocks.route.params.id = 'book-1';
  mocks.route.query = {};
  mocks.routerPush.mockReset();
  mocks.fetchDetail.mockReset().mockResolvedValue(undefined);
  mocks.dismissActionError.mockReset();
  mocks.actionError.value = '';
  mocks.ensureShelvesLoaded.mockReset();
  mocks.goBack.mockReset();
  mocks.cancelMetadataLeave.mockReset();
  mocks.confirmMetadataLeave.mockReset();
  mocks.guardConfirmation.value = false;
  mocks.writesEnabled.value = true;
  mocks.outgoingCopyEnabled.value = true;
  mocks.transferDestinations.value = [];
  mocks.requestTransfer.mockReset();
  mocks.detailBook.value = originalBook();
  mocks.savedBook = {
    id: 'book-1',
    title: 'Updated title',
    authors: ['New Author'],
    tags: ['new-tag'],
    language: 'ja',
    published_at: '2026-08-28',
    comment: 'Updated note',
    star: 5,
    identifiers: { isbn: '9780000000000' },
    folders: ['fiction']
  } satisfies Book;
  mocks.currentSource.value = null;
  mocks.sources.value = [];
  mocks.progress.value = { char_offset: 25, percent: 25 };
  mocks.goRead.mockReset();
  mocks.saveReadProgress.mockReset().mockResolvedValue(undefined);
  mocks.platform = {};
  mocks.startDownload.mockReset();
  mocks.offline.state.value = 'not_downloaded';
  mocks.offline.error.value = '';
  mocks.offline.checked.value = true;
  mocks.offline.supported.value = false;
  usePdfOpenPreference().setPdfOpenMode('built-in');
  useEpubOpenPreference().setEpubOpenMode('default-app');
  mocks.deleteSourceComment.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  mounted?.app.unmount();
  mounted?.host.remove();
  mounted = null;
});

describe('BookDetailPage reading a book that is not downloaded', () => {
  let scrolled: Element[];

  beforeEach(() => {
    scrolled = [];
    Element.prototype.scrollIntoView = function () { scrolled.push(this); };
    mocks.offline.supported.value = true;
  });

  const prompt = (host: HTMLElement) => host.querySelector('.download-prompt');
  const promptButton = (host: HTMLElement) => prompt(host)?.querySelector<HTMLButtonElement>('button');

  async function openRequested(): Promise<HTMLElement> {
    mocks.route.query = { downloadRequired: '1' };
    const host = mountPage();
    await flush();
    return host;
  }

  it('shows the prompt under the actions and scrolls to it', async () => {
    const host = mountPage();
    await flush();
    expect(prompt(host)).toBeNull();

    mocks.route.query = { downloadRequired: '1' };
    await flush();

    expect(host.querySelector('.primary-actions')?.nextElementSibling).toBe(prompt(host));
    expect(prompt(host)?.textContent).toContain('Download this book to your device before you can read it.');
    expect(scrolled).toEqual([prompt(host)]);
  });

  it('downloads only on request, then offers the chapter first asked for', async () => {
    mocks.route.query = { downloadRequired: '1', section: '3' };
    const host = mountPage();
    await flush();
    expect(mocks.startDownload).not.toHaveBeenCalled();

    expect(promptButton(host)?.textContent?.trim()).toBe('Download to device');
    promptButton(host)?.click();
    expect(mocks.startDownload).toHaveBeenCalledTimes(1);

    mocks.offline.state.value = 'downloading';
    await flush();
    expect(promptButton(host)?.disabled).toBe(true);

    mocks.offline.state.value = 'downloaded';
    await flush();
    expect(prompt(host)?.textContent).toContain('This book is on your device.');
    promptButton(host)?.click();
    expect(mocks.goRead).toHaveBeenCalledWith('book-1', 3);
  });

  it('stays quiet for a book already downloaded', async () => {
    mocks.offline.checked.value = false;
    const host = await openRequested();
    expect(prompt(host)).toBeNull();

    mocks.offline.state.value = 'downloaded';
    mocks.offline.checked.value = true;
    await flush();

    expect(prompt(host)).toBeNull();
    expect(scrolled).toEqual([]);
  });
});

describe('BookDetailPage with a format PlainShelf cannot read', () => {
  const primaryButtons = (host: HTMLElement) =>
    [...host.querySelectorAll('.primary-actions .button.primary')].map((button) => button.textContent?.trim());

  function useSource(format: string): void {
    mocks.detailBook.value = { ...originalBook(), format, current_source: 'source-1' };
    mocks.currentSource.value = { id: 'source-1', created_at: '', comment: '', md5_hash: '', format };
    mocks.sources.value = [mocks.currentSource.value];
  }

  it('makes Download the main button and explains why, without progress', async () => {
    useSource('file');
    const host = mountPage();
    await flush();

    expect(primaryButtons(host)).toEqual([expect.stringMatching(/^Download/)]);
    expect(host.querySelector('[data-testid="file-only-note"]')?.textContent).toContain('PlainShelf cannot open this format');
    expect(host.querySelector('.progress-percent')).toBeNull();
    expect(host.querySelector('[data-testid="progress-device-note"]')).toBeNull();
  });

  it('offers reading again once a readable version is current', async () => {
    useSource('file');
    const host = mountPage();
    await flush();

    mocks.sources.value = [...mocks.sources.value, { ...mocks.currentSource.value, id: 'source-2', format: 'md' }];
    mocks.currentSource.value = mocks.sources.value[1];
    await flush();

    expect(primaryButtons(host)).toEqual(['Continue reading · 25%']);
    expect(host.querySelector('[data-testid="file-only-note"]')).toBeNull();
    expect(host.querySelector('.progress-percent')).not.toBeNull();
  });

  it('does not ask for an offline copy in order to read', async () => {
    useSource('file');
    mocks.offline.supported.value = true;
    mocks.route.query = { downloadRequired: '1' };
    const host = mountPage();
    await flush();

    expect(host.querySelector('.download-prompt')).toBeNull();
  });
});

describe('BookDetailPage metadata editor', () => {
  it('opens and cancels the modal without changing the route or adding history', async () => {
    const host = mountPage();
    await flush();

    editMetadataButton(host)?.click();
    await flush();
    expect(host.querySelector('.metadata-modal-stub')?.getAttribute('data-book-id')).toBe('book-1');

    host.querySelector<HTMLButtonElement>('.metadata-close')?.click();
    await flush();
    expect(host.querySelector('.metadata-modal-stub')).toBeNull();
    expect(mocks.routerPush).not.toHaveBeenCalled();
  });

  it('applies every returned metadata field immediately while preserving detail state', async () => {
    const host = mountPage();
    await flush();
    host.querySelector<HTMLButtonElement>('.expand-chapters')?.click();
    editMetadataButton(host)?.click();
    await flush();

    host.querySelector<HTMLButtonElement>('.metadata-save')?.click();
    await flush();

    const rendered = host.querySelector('.book-json')?.textContent ?? '';
    for (const value of [
      'Updated title', 'New Author', 'new-tag', 'ja', '2026-08-28',
      'Updated note', '5', '9780000000000'
    ]) {
      expect(rendered).toContain(value);
    }
    expect(host.querySelector('.chapter-state')?.textContent).toBe('expanded');
    expect(host.textContent).toContain('Book details saved.');
    expect(mocks.fetchDetail).toHaveBeenCalledTimes(1);
    expect(mocks.routerPush).not.toHaveBeenCalled();
  });

  it.each([
    ['the book\'s own mark', { nsfw: true }],
    ['a folder rule', { nsfw_folder: { path: 'Fiction/Adult' } }]
  ])('re-reads the book when a save marks it through %s', async (_name, mark) => {
    mocks.savedBook = { ...mocks.savedBook, ...mark };

    const host = mountPage();
    await flush();
    expect(mocks.fetchDetail).toHaveBeenCalledTimes(1);

    editMetadataButton(host)?.click();
    await flush();
    host.querySelector<HTMLButtonElement>('.metadata-save')?.click();
    await flush();

    expect(mocks.fetchDetail).toHaveBeenCalledTimes(2);
  });

  it('propagates modal draft state to the route and unload guard', async () => {
    const host = mountPage();
    await flush();
    editMetadataButton(host)?.click();
    await flush();

    host.querySelector<HTMLButtonElement>('.metadata-dirty')?.click();
    expect(mocks.guardDirty.value).toBe(true);

    host.querySelector<HTMLButtonElement>('.metadata-close')?.click();
    expect(mocks.guardDirty.value).toBe(false);
  });

  it('does not render or open the editor on a read-only provider', async () => {
    mocks.writesEnabled.value = false;
    mocks.outgoingCopyEnabled.value = false;
    const host = mountPage();
    await flush();

    expect(editMetadataButton(host)).toBeUndefined();
    expect(host.querySelector('.metadata-modal-stub')).toBeNull();
    expect(mocks.routerPush).not.toHaveBeenCalled();
  });
});

describe('BookDetailPage import note removal', () => {
  function noteDialog(host: HTMLElement): HTMLElement | null {
    return host.querySelector<HTMLElement>('[data-modal-title="Remove import note?"]');
  }

  it('removes the note of the book the dialog was opened on', async () => {
    mocks.currentSource.value = { id: 'source-1', created_at: '', comment: '轉換備註', md5_hash: '' };
    const host = mountPage();
    await flush();

    host.querySelector<HTMLButtonElement>('.remove-import-note')?.click();
    await flush();
    expect(noteDialog(host)).not.toBeNull();

    [...(noteDialog(host)?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
      .find((button) => button.textContent === 'confirm')?.click();
    await flush();

    expect(mocks.deleteSourceComment).toHaveBeenCalledWith('book-1', 'source-1');
    expect(mocks.fetchDetail).toHaveBeenCalled();
    expect(noteDialog(host)).toBeNull();
  });

  it('drops a pending removal when the route moves to another book', async () => {
    mocks.currentSource.value = { id: 'source-1', created_at: '', comment: '轉換備註', md5_hash: '' };
    const host = mountPage();
    await flush();

    host.querySelector<HTMLButtonElement>('.remove-import-note')?.click();
    await flush();
    expect(noteDialog(host)).not.toBeNull();

    mocks.route.params.id = 'book-2';
    mocks.currentSource.value = { id: 'source-2', created_at: '', comment: '別本的備註', md5_hash: '' };
    await flush();

    expect(noteDialog(host)).toBeNull();
    expect(mocks.deleteSourceComment).not.toHaveBeenCalled();
  });
});

describe('BookDetailPage transfer on a read-only shelf', () => {
  it('opens the transfer modal though every other write is withdrawn', async () => {
    mocks.writesEnabled.value = false;
    mocks.outgoingCopyEnabled.value = true;
    mocks.transferDestinations.value = [{ id: 'other', name: 'Other', readOnly: false }];
    const host = mountPage();
    await flush();

    const entry = [...host.querySelectorAll('*')].find(
      (el) => el.textContent?.trim() === 'Transfer to another shelf…' && el.children.length === 0
    );
    expect(entry).toBeTruthy();
    (entry as HTMLElement).click();
    await flush();

    expect(mocks.requestTransfer).toHaveBeenCalled();
  });
});

describe('BookDetailPage opening originals in another program', () => {
  const sources = [
    { id: 'text', format: 'md', created_at: '2026-12-03' },
    { id: 'old-epub', format: 'epub', created_at: '2026-12-01' },
    { id: 'new-epub', format: 'epub', created_at: '2026-12-02' }
  ];
  const openEpubButton = (host: HTMLElement) =>
    host.querySelector<HTMLButtonElement>('[data-testid="open-epub-original"]');
  const externalNote = (host: HTMLElement) => host.querySelector('[data-testid="external-open-note"]');

  it('opens the newest EPUB original while Read keeps the conversion', async () => {
    const openSourceExternally = vi.fn().mockResolvedValue({});
    mocks.platform = { openSourceExternally };
    mocks.sources.value = sources;
    const host = mountPage();
    await flush();

    openEpubButton(host)?.click();
    await flush();
    expect(openSourceExternally).toHaveBeenCalledWith('book-1', 'new-epub');
    expect(externalNote(host)?.textContent).toContain('convert the original again');

    host.querySelector<HTMLButtonElement>('.read-button')?.click();
    expect(mocks.goRead).toHaveBeenCalledWith('book-1');
    expect(openSourceExternally).toHaveBeenCalledTimes(1);
  });

  it('views the newest EPUB original in the app only where the platform can', async () => {
    mocks.platform = { viewsEpubOriginals: true };
    mocks.sources.value = sources;
    const host = mountPage();
    await flush();

    host.querySelector<HTMLButtonElement>('[data-testid="view-epub-original"]')?.click();
    expect(mocks.routerPush).toHaveBeenCalledWith({
      name: 'epub-original',
      params: { bookId: 'book-1', sourceId: 'new-epub' }
    });
    expect(openEpubButton(host)).toBeNull();
  });

  it.each([
    ['built-in', 'view-epub-original'],
    ['default-app', 'open-epub-original']
  ] as const)('offers only one button for the original in %s mode where both work', async (mode, shown) => {
    mocks.platform = { viewsEpubOriginals: true, openSourceExternally: vi.fn() };
    useEpubOpenPreference().setEpubOpenMode(mode);
    mocks.sources.value = sources;
    const host = mountPage();
    await flush();

    expect([...host.querySelectorAll<HTMLElement>('[data-testid$="-epub-original"]')].map((el) => el.dataset.testid)).toEqual([shown]);
    expect(externalNote(host) !== null).toBe(mode === 'default-app');
  });

  it('offers nothing where the platform cannot open files', async () => {
    mocks.sources.value = sources;
    const host = mountPage();
    await flush();

    expect(openEpubButton(host)).toBeNull();
    expect(host.querySelector('[data-testid="view-epub-original"]')).toBeNull();
    expect(externalNote(host)).toBeNull();
  });

  it.each([
    ['built-in', 1],
    ['default-app', 0]
  ] as const)('restarts a finished PDF with the %s reader, resetting progress %i times', async (mode, resets) => {
    mocks.platform = { openSourceExternally: vi.fn() };
    usePdfOpenPreference().setPdfOpenMode(mode);
    mocks.detailBook.value = { ...originalBook(), format: 'pdf' };
    mocks.progress.value = { char_offset: 9, percent: 100 };
    const host = mountPage();
    await flush();

    host.querySelector<HTMLButtonElement>('.read-button')?.click();
    await flush();
    await flush();

    expect(mocks.saveReadProgress).toHaveBeenCalledTimes(resets);
    expect(mocks.goRead).toHaveBeenCalledWith('book-1');
    expect(externalNote(host) !== null).toBe(mode === 'default-app');
  });
});
