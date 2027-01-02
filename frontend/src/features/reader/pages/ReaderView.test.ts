// @vitest-environment jsdom
import { createApp, defineComponent, h, ref, type App, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const reader = vi.hoisted(() => {
  return {
    book: undefined as unknown as Ref<unknown>,
    bookFormat: undefined as unknown as Ref<string>,
    pages: undefined as unknown as Ref<unknown[]>,
    pdfDocument: undefined as unknown as Ref<unknown>,
    pdfOutline: undefined as unknown as Ref<unknown>,
    pageDirection: undefined as unknown as Ref<string>,
    currentSectionIndex: undefined as unknown as Ref<number>,
    sections: undefined as unknown as Ref<unknown[]>,
    goPrevSection: vi.fn(),
    goNextSection: vi.fn(),
    syncCurrentScroll: vi.fn(),
    jumpBack: vi.fn(),
    jumpForward: vi.fn(),
    jumpToSearchHit: vi.fn(),
    markFinished: vi.fn(),
    comicTurn: vi.fn(),
    comicJumpTo: vi.fn(),
    comicTurnScreen: vi.fn(),
    comicCloseControls: vi.fn(() => false),
    textTurn: vi.fn(),
  closeControls: vi.fn(() => false)
  };
});

const series = vi.hoisted(() => ({
  position: undefined as unknown as Ref<unknown>,
  nextBook: undefined as unknown as Ref<unknown>
}));

const settings = vi.hoisted(() => ({ theme: undefined as unknown as Ref<string> }));

const runtime = vi.hoisted(() => ({ reader: false, mobilePresentation: false }));
const router = vi.hoisted(() => ({
  back: vi.fn(),
  push: vi.fn(),
  replace: vi.fn()
}));

vi.mock('@/features/reader/composables/useReader', async () => {
  const { ref: makeRef } = await vi.importActual<typeof import('vue')>('vue');
  reader.book = makeRef(null);
  reader.bookFormat = makeRef('txt');
  reader.pages = makeRef([]);
  reader.pdfDocument = makeRef(null);
  reader.pdfOutline = makeRef('loading');
  reader.pageDirection = makeRef('ltr');
  reader.currentSectionIndex = makeRef(1);
  reader.sections = makeRef([{}, {}, {}]);
  return {
    useReader: () => ({
      book: reader.book,
      title: makeRef(''),
      bookFormat: reader.bookFormat,
      pages: reader.pages,
      pdfDocument: reader.pdfDocument,
      pdfOutline: reader.pdfOutline,
      pageDirection: reader.pageDirection,
      currentSourceId: makeRef(''),
      sections: reader.sections,
      currentSectionIndex: reader.currentSectionIndex,
      currentSection: makeRef(null),
      currentOffset: makeRef(0),
      totalOffset: makeRef(0),
      canJumpBack: makeRef(false),
      canJumpForward: makeRef(false),
      progress: makeRef(null),
      loading: makeRef(false),
      error: makeRef(''),
      saveError: makeRef(''),
      readerRef: makeRef(null),
      fetchReaderData: vi.fn().mockResolvedValue(undefined),
      onScroll: vi.fn(),
      goPrevSection: reader.goPrevSection,
      goNextSection: reader.goNextSection,
      goPrevSectionEnd: vi.fn(),
      goToSection: vi.fn().mockResolvedValue(undefined),
      jumpToOffset: vi.fn(),
      jumpToSection: vi.fn(),
      jumpToSearchHit: reader.jumpToSearchHit,
      endSearchJumps: vi.fn(),
      jumpBack: reader.jumpBack,
      jumpForward: reader.jumpForward,
      syncCurrentScroll: reader.syncCurrentScroll,
      markFinished: reader.markFinished,
      flushReadingProgress: vi.fn().mockResolvedValue(undefined),
      startProgressAutosave: vi.fn(),
      stopProgressAutosave: vi.fn().mockResolvedValue(undefined)
    })
  };
});

vi.mock('@/features/reader/composables/useSeriesContinuation', async () => {
  const { ref: makeRef } = await vi.importActual<typeof import('vue')>('vue');
  series.position = makeRef(null);
  series.nextBook = makeRef(null);
  return {
    useSeriesContinuation: () => ({
      position: series.position,
      nextBook: series.nextBook,
      nextHasProgress: makeRef(false)
    })
  };
});

vi.mock('@/features/reader/composables/useReaderPresentation', () => ({
  useMobileReaderPresentation: () => ref(runtime.mobilePresentation)
}));

vi.mock('@/platform/runtime', () => ({
  isReaderRuntime: () => runtime.reader,
  isMobileRuntime: () => false
}));

vi.mock('@/features/reader/composables/useReaderSettings', async () => {
  const actual = await vi.importActual<
    typeof import('@/features/reader/composables/useReaderSettings')
  >('@/features/reader/composables/useReaderSettings');
  settings.theme = ref('light');
  return {
    ...actual,
    useReaderSettings: () => ({
      fontSize: ref(20),
      fontFamily: ref('system'),
      theme: settings.theme,
      isAtMinFontSize: ref(false),
      isAtMaxFontSize: ref(false),
      increaseFontSize: vi.fn(),
      decreaseFontSize: vi.fn(),
      setFontFamily: vi.fn()
    })
  };
});

vi.mock('@/features/reader/composables/useReadingHeartbeat', () => ({
  useReadingHeartbeat: () => ({ start: vi.fn(), stop: vi.fn() })
}));

const cover = vi.hoisted(() => ({ writesEnabled: false, fromPage: vi.fn(), fromPdfPage: vi.fn() }));

vi.mock('@/composables/useWriteAccess', () => ({
  useWriteAccess: () => ({ writesEnabled: ref(cover.writesEnabled) })
}));

vi.mock('@/composables/setCoverFromPage', () => ({
  setCoverFromPage: cover.fromPage
}));

vi.mock('@/composables/setCoverFromPdf', () => ({
  setCoverFromPdfPage: cover.fromPdfPage
}));

const bookActions = vi.hoisted(() => ({ downloadBook: vi.fn() }));

vi.mock('@/composables/useBookActions', async () => {
  const { ref: makeRef } = await vi.importActual<typeof import('vue')>('vue');
  return {
    useBookActions: () => ({
      downloading: makeRef(false),
      actionError: makeRef(''),
      downloadBook: bookActions.downloadBook
    })
  };
});

vi.mock('@/composables/useDocumentTitle', () => ({
  useDocumentTitle: vi.fn()
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: 'book-1' }, query: {}, fullPath: '/reader/book-1' }),
  useRouter: () => router,
  onBeforeRouteLeave: vi.fn()
}));

const READER_PROPS = vi.hoisted(() => [
  'bookId',
  'title',
  'bookFormat',
  'sourceId',
  'sections',
  'currentSectionIndex',
  'currentSection',
  'progressPercent',
  'loading',
  'error',
  'saveError',
  'showBackNavigation',
  'isAtMinFontSize',
  'isAtMaxFontSize',
  'hasNextBook'
]);

vi.mock('@/features/reader/components/ComicReaderView.vue', () => ({
  default: defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, expose, slots }) {
      expose({ turn: reader.comicTurn, jumpTo: reader.comicJumpTo, turnScreen: reader.comicTurnScreen, closeControls: reader.comicCloseControls });
      return () => h('div', { class: 'comic-reader' }, [
        attrs['can-set-cover']
          ? h('button', { class: 'set-cover', onClick: () => (attrs.onSetCover as (index: number) => void)(1) })
          : null,
        slots.end?.(),
        slots['error-actions']?.()
      ]);
    }
  })
}));

vi.mock('@/features/reader/components/DesktopReaderView.vue', () => ({
  default: defineComponent({
    props: READER_PROPS,
    emits: ['back', 'open-book-detail', 'open-chapter-modal', 'open-font-modal', 'previous-section', 'next-section', 'next-book'],
    setup(props, { emit, expose, slots }) {
      expose({ turnScreen: reader.textTurn, closeControls: reader.closeControls });
      return () =>
        h('div', { class: 'desktop-reader' }, [
          Reflect.get(props, 'showBackNavigation')
            ? h('button', { class: 'reader-back-stub', onClick: () => emit('back') }, 'back')
            : null,
          h('button', { class: 'nav-prev', onClick: () => emit('previous-section') }, 'prev'),
          h('button', { class: 'nav-next', onClick: () => emit('next-section') }, 'next'),
          h('button', { class: 'open-chapter', onClick: () => emit('open-chapter-modal') }, 'chapters'),
          h('button', { class: 'open-book-detail', onClick: () => emit('open-book-detail') }, 'detail'),
          Reflect.get(props, 'hasNextBook')
            ? h('button', { class: 'nav-next-book', onClick: () => emit('next-book') }, 'next book')
            : null,
          slots.end?.()
        ]);
    }
  })
}));

vi.mock('@/features/reader/components/MobileReaderView.vue', () => ({
  default: defineComponent({
    props: READER_PROPS,
    emits: ['back', 'open-book-detail'],
    setup(props, { emit, expose }) {
      expose({ turnScreen: reader.textTurn });
      return () =>
        h('div', { class: 'mobile-reader' }, [
          Reflect.get(props, 'showBackNavigation')
            ? h('button', { class: 'reader-back-stub', onClick: () => emit('back') }, 'back')
            : null,
          h('button', { class: 'open-book-detail', onClick: () => emit('open-book-detail') }, 'detail')
        ]);
    }
  })
}));

vi.mock('@/features/reader/components/ChapterModal.vue', () => ({
  default: defineComponent({
    props: ['open', 'sections', 'currentSectionIndex'],
    emits: ['close', 'select-section'],
    setup: (props, { emit }) => () => h('div', { class: 'chapter-modal-stub' },
      (props.sections as { disabled?: boolean }[]).map((section, index) => h('button', {
        class: { active: index === props.currentSectionIndex },
        disabled: section.disabled,
        onClick: () => emit('select-section', index)
      })))
  })
}));

vi.mock('@/features/reader/components/FontSelectionModal.vue', () => ({
  default: defineComponent({
    props: ['open', 'fontFamily'],
    emits: ['close', 'select'],
    setup: () => () => h('div')
  })
}));

import ReaderView from './ReaderView.vue';
import { useReaderTypography } from '@/features/reader/composables/useReaderTypography';
import { setReadingMode } from '@/composables/usePageTurnPreference';

let mounted: { app: App; host: HTMLElement } | null = null;

function mount(): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp({ setup: () => () => h(ReaderView) });
  app.mount(host);
  mounted = { app, host };
  return host;
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await new Promise((resolve) => setTimeout(resolve));
}

function press(key: 'ArrowLeft' | 'ArrowRight' | 'Escape'): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  document.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  runtime.reader = false;
  runtime.mobilePresentation = false;
  router.back.mockReset();
  router.push.mockReset();
  router.replace.mockReset();
  reader.goPrevSection.mockReset();
  reader.goNextSection.mockReset();
  reader.jumpBack.mockReset();
  reader.jumpForward.mockReset();
  reader.syncCurrentScroll.mockReset().mockResolvedValue(undefined);
  reader.markFinished.mockReset().mockResolvedValue(undefined);
  reader.comicTurn.mockReset();
  reader.comicJumpTo.mockReset();
  reader.comicTurnScreen.mockReset().mockReturnValue(true);
  reader.comicCloseControls.mockReset().mockReturnValue(false);
  reader.pdfOutline.value = 'loading';
  reader.textTurn.mockReset();
  reader.closeControls.mockReset().mockReturnValue(false);
  setReadingMode('scroll');
  series.position.value = null;
  series.nextBook.value = null;
  reader.book.value = null;
  bookActions.downloadBook.mockReset();
  reader.bookFormat.value = 'txt';
  reader.pages.value = [];
  reader.pdfDocument.value = null;
  cover.writesEnabled = false;
  cover.fromPage.mockReset().mockResolvedValue(undefined);
  cover.fromPdfPage.mockReset().mockResolvedValue(undefined);
  settings.theme.value = 'light';
  reader.pageDirection.value = 'ltr';
  reader.currentSectionIndex.value = 1;
  reader.sections.value = [{}, {}, {}];
});

afterEach(() => {
  mounted?.app.unmount();
  mounted?.host.remove();
  mounted = null;
  document.body.innerHTML = '';
});

describe('ReaderView navigation chrome', () => {
  it.each([
    ['desktop', false],
    ['mobile', true]
  ])('hides PlainShelf back navigation in the standalone %s reader', async (_, mobile) => {
    runtime.reader = true;
    runtime.mobilePresentation = mobile;
    const host = mount();
    await flush();

    expect(host.querySelector('.reader-back-stub')).toBeNull();
  });

  it.each([
    ['desktop', false],
    ['mobile', true]
  ])('applies a layout change to the %s reader and returns to the reading position', async (_, mobile) => {
    runtime.mobilePresentation = mobile;
    const host = mount();
    await flush();
    const view = host.querySelector<HTMLElement>(mobile ? '.mobile-reader' : '.desktop-reader')!;
    expect(view.style.getPropertyValue('--reader-line-height')).toBe('1.9');
    expect(reader.syncCurrentScroll).not.toHaveBeenCalled();

    const { setTypography, resetTypography } = useReaderTypography();
    setTypography('lineSpacing', 'relaxed');
    await flush();
    expect(view.style.getPropertyValue('--reader-line-height')).toBe('2.2');
    expect(reader.syncCurrentScroll).toHaveBeenCalledTimes(1);

    resetTypography();
    await flush();
    expect(view.style.getPropertyValue('--reader-line-height')).toBe('1.9');
  });

  it.each(['scroll', 'pages'] as const)(
    'walks the jump history with Alt and the arrow keys in %s mode, leaving the browser and chapters alone',
    async (mode) => {
      setReadingMode(mode);
      mount();
      await flush();

      const events = ['ArrowLeft', 'ArrowRight'].map((key) => {
        const event = new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true });
        document.dispatchEvent(event);
        return event;
      });

      expect(events.map((event) => event.defaultPrevented)).toEqual([true, true]);
      expect(reader.jumpBack).toHaveBeenCalledTimes(1);
      expect(reader.jumpForward).toHaveBeenCalledTimes(1);
      expect(reader.goPrevSection).not.toHaveBeenCalled();
      expect(reader.goNextSection).not.toHaveBeenCalled();
      expect(reader.textTurn).not.toHaveBeenCalled();
    }
  );

  it('changes chapters without navigating browser history', async () => {
    const host = mount();
    await flush();

    host.querySelector<HTMLButtonElement>('.nav-next')!.click();
    host.querySelector<HTMLButtonElement>('.nav-prev')!.click();

    expect(reader.goNextSection).toHaveBeenCalledTimes(1);
    expect(reader.goPrevSection).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe('ReaderView file-only formats', () => {
  it.each([
    ['desktop', false],
    ['mobile', true]
  ])('shows only the download notice for an epub book in the %s reader', async (_, mobile) => {
    runtime.mobilePresentation = mobile;
    reader.bookFormat.value = 'epub';
    const host = mount();
    await flush();

    const notice = host.querySelector('[data-testid="reader-file-only"]');
    expect(notice?.textContent).toContain('This format can only be downloaded for now.');
    expect(host.querySelector('.nav-next')).toBeNull();
    expect(host.querySelector('.comic-reader')).toBeNull();

    notice!.querySelector<HTMLButtonElement>('button')!.click();
    expect(router.push).toHaveBeenCalledWith('/books/book-1');
  });
});

describe('ReaderView keyboard chapter navigation', () => {
  it('changes chapter with arrow keys when nothing is focused', async () => {
    mount();
    await flush();

    press('ArrowLeft');
    expect(reader.goPrevSection).toHaveBeenCalledTimes(1);

    press('ArrowRight');
    expect(reader.goNextSection).toHaveBeenCalledTimes(1);
  });

  it('leaves the arrow keys to move the caret inside text inputs', async () => {
    mount();
    await flush();

    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    expect(press('ArrowLeft').defaultPrevented).toBe(false);
    expect(press('ArrowRight').defaultPrevented).toBe(false);
    expect(reader.goPrevSection).not.toHaveBeenCalled();
    expect(reader.goNextSection).not.toHaveBeenCalled();
    input.remove();

    const textarea = document.createElement('textarea');
    document.body.append(textarea);
    textarea.focus();
    press('ArrowRight');
    expect(reader.goNextSection).not.toHaveBeenCalled();
    textarea.remove();

    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    editable.tabIndex = 0;
    document.body.append(editable);
    editable.focus();
    press('ArrowRight');
    expect(reader.goNextSection).not.toHaveBeenCalled();
    editable.remove();
  });

  it('does not step past the first or last chapter', async () => {
    mount();
    await flush();

    reader.currentSectionIndex.value = 0;
    press('ArrowLeft');
    expect(reader.goPrevSection).not.toHaveBeenCalled();

    reader.currentSectionIndex.value = reader.sections.value.length - 1;
    press('ArrowRight');
    expect(reader.goNextSection).not.toHaveBeenCalled();
  });

  it('claims the arrow keys it handles, including at the first or last chapter', async () => {
    mount();
    await flush();

    expect(press('ArrowRight').defaultPrevented).toBe(true);

    reader.currentSectionIndex.value = 0;
    expect(press('ArrowLeft').defaultPrevented).toBe(true);

    reader.currentSectionIndex.value = reader.sections.value.length - 1;
    expect(press('ArrowRight').defaultPrevented).toBe(true);
  });

  it('ignores the arrow keys while a modal is open', async () => {
    const host = mount();
    await flush();

    host.querySelector<HTMLButtonElement>('.open-chapter')!.click();
    await flush();

    press('ArrowLeft');
    press('ArrowRight');
    expect(reader.goPrevSection).not.toHaveBeenCalled();
    expect(reader.goNextSection).not.toHaveBeenCalled();
  });
});


it.each([
  ['ltr', 'ArrowRight', 'ArrowLeft'],
  ['rtl', 'ArrowLeft', 'ArrowRight'],
  ['ttb', 'ArrowRight', 'ArrowLeft']
] as const)('hands %s comic arrow keys to the comic reader as page turns', async (direction, nextKey, previousKey) => {
  reader.bookFormat.value = 'images';
  reader.pageDirection.value = direction;
  mount();
  await flush();
  press(nextKey);
  expect(reader.comicTurn).toHaveBeenLastCalledWith(true);
  press(previousKey);
  expect(reader.comicTurn).toHaveBeenLastCalledWith(false);
  expect(reader.goNextSection).not.toHaveBeenCalled();
  expect(reader.goPrevSection).not.toHaveBeenCalled();
});

describe('ReaderView pdf', () => {
  it.each([
    ['ltr', 'ArrowRight', 'ArrowLeft'],
    ['rtl', 'ArrowLeft', 'ArrowRight']
  ] as const)('turns %s pages with the comic arrow keys', async (direction, nextKey, previousKey) => {
    reader.bookFormat.value = 'pdf';
    reader.pageDirection.value = direction;
    const host = mount();
    await flush();
    expect(host.querySelector('.comic-reader')).not.toBeNull();
    expect(host.querySelector('[data-testid="reader-file-only"]')).toBeNull();

    press(nextKey);
    expect(reader.comicTurn).toHaveBeenLastCalledWith(true);
    press(previousKey);
    expect(reader.comicTurn).toHaveBeenLastCalledWith(false);
    expect(reader.goNextSection).not.toHaveBeenCalled();
  });

  it.each(['images', 'pdf'])('moves through the jump history of %s with Alt and the arrow keys, slider focused or not', async (format) => {
    reader.bookFormat.value = format;
    mount();
    await flush();
    const slider = document.body.appendChild(document.createElement('input'));
    slider.type = 'range';
    const pressAlt = (key: string, target: EventTarget) => {
      const event = new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    };
    pressAlt('ArrowLeft', document);
    slider.focus();
    pressAlt('ArrowRight', slider);
    expect(reader.jumpBack).toHaveBeenCalledOnce();
    expect(reader.jumpForward).toHaveBeenCalledOnce();
    expect(reader.comicTurn).not.toHaveBeenCalled();
  });

  it('turns comic screens with the paging keys and leaves the vertical arrows to scroll', async () => {
    reader.bookFormat.value = 'images';
    reader.pageDirection.value = 'rtl';
    mount();
    await flush();
    const pressKey = (init: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      document.dispatchEvent(event);
      return event.defaultPrevented;
    };
    for (const init of [{ key: 'PageDown' }, { key: ' ' }]) expect(pressKey(init)).toBe(true);
    for (const init of [{ key: 'PageUp' }, { key: ' ', shiftKey: true }]) expect(pressKey(init)).toBe(true);
    expect(reader.comicTurnScreen.mock.calls).toEqual([[true], [true], [false], [false]]);
    for (const key of ['ArrowUp', 'ArrowDown']) expect(pressKey({ key })).toBe(false);
    expect(reader.comicTurn).not.toHaveBeenCalled();

    reader.comicTurnScreen.mockReturnValue(false);
    expect(pressKey({ key: 'PageDown' })).toBe(false);
  });

  it('closes the comic controls with Escape before leaving, the page slider focused or not', async () => {
    reader.bookFormat.value = 'images';
    mount();
    await flush();
    const slider = document.body.appendChild(document.createElement('input'));
    slider.type = 'range';
    slider.focus();
    reader.comicCloseControls.mockReturnValueOnce(true);
    press('Escape');
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
    press('Escape');
    expect(router.back.mock.calls.length + router.push.mock.calls.length + router.replace.mock.calls.length).toBe(1);
  });

  it('marks the last bookmark at or before the page and jumps to the page of a chosen one', async () => {
    reader.bookFormat.value = 'pdf';
    reader.currentSectionIndex.value = 5;
    reader.pdfOutline.value = [
      { title: 'One', depth: 0, page: 0 },
      { title: 'Two', depth: 0, page: 4 },
      { title: 'Two, part one', depth: 1, page: 4 },
      { title: 'Website', depth: 0, page: null },
      { title: 'Three', depth: 0, page: 8 }
    ];
    const host = mount();
    await flush();
    const entries = [...host.querySelectorAll<HTMLButtonElement>('.chapter-modal-stub button')];
    expect(entries.findIndex((entry) => entry.classList.contains('active'))).toBe(2);
    expect(entries.map((entry) => entry.disabled)).toEqual([false, false, false, true, false]);
    entries[4].click();
    expect(reader.comicJumpTo).toHaveBeenCalledExactlyOnceWith(8);
  });

  it('keeps the arrow keys as page turns in the text page mode', async () => {
    setReadingMode('pages');
    reader.bookFormat.value = 'pdf';
    mount();
    await flush();
    press('ArrowRight');
    expect(reader.comicTurn).toHaveBeenCalledWith(true);
    expect(reader.textTurn).not.toHaveBeenCalled();
  });
});

describe('ReaderView text search', () => {
  const text = 'The first cat.\n\nA second cat.';

  function key(init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    document.dispatchEvent(event);
    return event;
  }

  const searchBox = () => document.querySelector<HTMLInputElement>('.reader-search-input');
  const hits = () => [...document.querySelectorAll<HTMLButtonElement>('.reader-search-hit')];
  const status = () => document.querySelector('.reader-search-status')?.textContent;

  async function type(query: string): Promise<void> {
    const box = searchBox()!;
    box.value = query;
    box.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(status()).not.toMatch(/Searching|on this device/));
  }

  beforeEach(() => {
    reader.sections.value = [{ index: 0, startOffset: 0, endOffset: text.length, title: '', text }];
  });

  it.each([{ ctrlKey: true }, { metaKey: true }])('opens with the find shortcut %j and goes to a hit', async (modifier) => {
    mount();
    await flush();

    expect(key({ key: 'f', ...modifier }).defaultPrevented).toBe(true);
    await flush();
    await type('CAT');
    expect(status()).toBe('Matches: 2');
    hits()[1].click();
    await flush();

    expect(searchBox()).toBeNull();
    expect(reader.jumpToSearchHit).toHaveBeenCalledWith(
      expect.objectContaining({ sectionIndex: 0, blockIndex: 1, occurrence: 0 }),
      expect.any(Function)
    );
  });

  it('ends the search with Escape before leaving the reader', async () => {
    reader.closeControls.mockReturnValue(false);
    mount();
    await flush();
    key({ key: 'f', ctrlKey: true });
    await flush();
    await type('cat');
    hits()[0].click();
    await flush();

    press('Escape');
    await flush();
    expect(router.replace).not.toHaveBeenCalled();
    press('Escape');
    expect(router.replace).toHaveBeenCalledWith('/books/book-1');
  });

  it.each(['images', 'pdf'])('leaves the find shortcut to the browser for %s', async (format) => {
    reader.bookFormat.value = format;
    mount();
    await flush();
    expect(key({ key: 'f', ctrlKey: true }).defaultPrevented).toBe(false);
    await flush();
    expect(searchBox()).toBeNull();
  });
});

describe('ReaderView keyboard page turns', () => {
  function key(init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    document.dispatchEvent(event);
    return event;
  }

  it.each([
    ['desktop', false],
    ['mobile', true]
  ])('turns screens in the %s reader with paging keys', async (_, mobile) => {
    runtime.mobilePresentation = mobile;
    setReadingMode('pages');
    mount();
    await flush();

    for (const init of [{ key: 'PageDown' }, { key: ' ' }, { key: 'ArrowRight' }, { key: 'ArrowDown' }]) {
      expect(key(init).defaultPrevented).toBe(true);
    }
    for (const init of [{ key: 'PageUp' }, { key: ' ', shiftKey: true }, { key: 'ArrowLeft' }, { key: 'ArrowUp' }]) {
      key(init);
    }

    expect(reader.textTurn.mock.calls.map(([direction]) => direction)).toEqual([
      'next', 'next', 'next', 'next', 'previous', 'previous', 'previous', 'previous'
    ]);
    expect(reader.goNextSection).not.toHaveBeenCalled();
    expect(reader.goPrevSection).not.toHaveBeenCalled();
  });

  it('leaves Space to a focused button', async () => {
    setReadingMode('pages');
    const host = mount();
    await flush();

    host.querySelector<HTMLButtonElement>('.nav-next')!.focus();
    const event = key({ key: ' ' });

    expect(event.defaultPrevented).toBe(false);
    expect(reader.textTurn).not.toHaveBeenCalled();
  });

  it('leaves modified keys to the browser', async () => {
    setReadingMode('pages');
    mount();
    await flush();

    expect(key({ key: 'ArrowRight', ctrlKey: true }).defaultPrevented).toBe(false);
    expect(key({ key: 'ArrowRight', altKey: true, shiftKey: true }).defaultPrevented).toBe(false);
    expect(reader.jumpForward).not.toHaveBeenCalled();
    expect(reader.textTurn).not.toHaveBeenCalled();
  });
});

describe('ReaderView series continuation', () => {
  const next = { id: 'book-2', title: 'Saga 2', authors: [], tags: [], folders: [] };
  const atSagaOne = () => {
    series.position.value = { name: 'Saga', position: 1, total: 2, next };
    series.nextBook.value = next;
  };

  it('shows the end-of-book card only on the last chapter', async () => {
    atSagaOne();
    const host = mount();
    await flush();
    expect(host.querySelector('[data-series-end]')).toBeNull();

    reader.currentSectionIndex.value = 2;
    await flush();
    expect(host.querySelector('[data-series-end]')?.textContent).toContain('Saga 2');
  });

  it.each([
    ['the card', '[data-testid="series-continue"]'],
    ['the next-book button', '.nav-next-book']
  ])('marks the book finished, then replaces it with the next one from %s', async (_, selector) => {
    atSagaOne();
    reader.currentSectionIndex.value = 2;
    const host = mount();
    await flush();

    host.querySelector<HTMLButtonElement>(selector)!.click();
    await flush();

    expect(reader.markFinished).toHaveBeenCalledOnce();
    expect(router.replace).toHaveBeenCalledWith({ name: 'reader', params: { id: 'book-2' } });
    expect(router.push).not.toHaveBeenCalled();
    expect(reader.markFinished.mock.invocationCallOrder[0]).toBeLessThan(router.replace.mock.invocationCallOrder[0]);
  });
});

describe('ReaderView handled keys', () => {
  it.each(['scroll', 'pages'] as const)('leaves an arrow a toolbar already used alone in %s mode', async (mode) => {
    setReadingMode(mode);
    const host = mount();
    await flush();
    const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
    host.addEventListener('keydown', (handled) => handled.preventDefault(), { once: true });
    host.dispatchEvent(event);

    expect(reader.textTurn).not.toHaveBeenCalled();
    expect(reader.goNextSection).not.toHaveBeenCalled();
  });
});

describe('ReaderView Escape key', () => {
  it('returns to the book detail page', async () => {
    mount();
    await flush();

    const event = press('Escape');

    expect(event.defaultPrevented).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/books/book-1');
  });

  it('is ignored in the standalone reader', async () => {
    runtime.reader = true;
    mount();
    await flush();

    const event = press('Escape');

    expect(event.defaultPrevented).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });

  it.each([false, true])('closes open reader controls before leaving (standalone: %s)', async (standalone) => {
    runtime.reader = standalone;
    reader.closeControls.mockReturnValue(true);
    mount();
    await flush();

    expect(press('Escape').defaultPrevented).toBe(true);
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('leaves Escape to an open modal', async () => {
    const host = mount();
    await flush();
    host.querySelector<HTMLButtonElement>('.open-chapter')!.click();
    await flush();

    press('Escape');

    expect(router.replace).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('is ignored while a text field has focus', async () => {
    const host = mount();
    await flush();
    const input = document.createElement('input');
    host.append(input);
    input.focus();

    press('Escape');

    expect(router.replace).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe('ReaderView set as cover', () => {
  beforeEach(() => {
    reader.pages.value = [{ name: '1', missing: false }, { name: '2', missing: false }];
  });

  it('draws the page of an open PDF', async () => {
    const doc = { numPages: 2 };
    reader.bookFormat.value = 'pdf';
    reader.pdfDocument.value = doc;
    cover.writesEnabled = true;
    mount().querySelector<HTMLButtonElement>('.set-cover')!.click();
    await flush();
    expect(cover.fromPdfPage).toHaveBeenCalledWith('book-1', doc, 1);
    expect(cover.fromPage).not.toHaveBeenCalled();
  });

  it('copies the page image of an images source', async () => {
    reader.bookFormat.value = 'images';
    cover.writesEnabled = true;
    mount().querySelector<HTMLButtonElement>('.set-cover')!.click();
    await flush();
    expect(cover.fromPage).toHaveBeenCalledWith('book-1', '', '2');
    expect(cover.fromPdfPage).not.toHaveBeenCalled();
  });

  it('is not offered for a PDF on a read-only shelf', () => {
    reader.bookFormat.value = 'pdf';
    expect(mount().querySelector('.set-cover')).toBeNull();
  });
});
