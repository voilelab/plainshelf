// @vitest-environment jsdom
import { createApp, defineComponent, h, ref, type App, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const reader = vi.hoisted(() => {
  return {
    bookFormat: undefined as unknown as Ref<string>,
    pageDirection: undefined as unknown as Ref<string>,
    currentSectionIndex: undefined as unknown as Ref<number>,
    sections: undefined as unknown as Ref<unknown[]>,
    goPrevSection: vi.fn(),
    goNextSection: vi.fn()
  };
});

const runtime = vi.hoisted(() => ({ reader: false, mobilePresentation: false }));
const router = vi.hoisted(() => ({
  back: vi.fn(),
  push: vi.fn(),
  replace: vi.fn()
}));

vi.mock('@/features/reader/composables/useReader', async () => {
  const { ref: makeRef } = await vi.importActual<typeof import('vue')>('vue');
  reader.bookFormat = makeRef('txt');
  reader.pageDirection = makeRef('ltr');
  reader.currentSectionIndex = makeRef(1);
  reader.sections = makeRef([{}, {}, {}]);
  return {
    useReader: () => ({
      title: makeRef(''),
      bookFormat: reader.bookFormat,
      pages: makeRef([]),
      pageDirection: reader.pageDirection,
      currentSourceId: makeRef(''),
      sections: reader.sections,
      currentSectionIndex: reader.currentSectionIndex,
      currentSection: makeRef(null),
      progress: makeRef(null),
      loading: makeRef(false),
      error: makeRef(''),
      saveError: makeRef(''),
      readerRef: makeRef(null),
      fetchReaderData: vi.fn().mockResolvedValue(undefined),
      onScroll: vi.fn(),
      goPrevSection: reader.goPrevSection,
      goNextSection: reader.goNextSection,
      goToSection: vi.fn().mockResolvedValue(undefined),
      syncCurrentScroll: vi.fn().mockResolvedValue(undefined),
      flushReadingProgress: vi.fn().mockResolvedValue(undefined),
      startProgressAutosave: vi.fn(),
      stopProgressAutosave: vi.fn().mockResolvedValue(undefined)
    })
  };
});

vi.mock('@/features/reader/composables/useReaderPresentation', () => ({
  useMobileReaderPresentation: () => ref(runtime.mobilePresentation)
}));

vi.mock('@/providers/runtime', () => ({
  isReaderRuntime: () => runtime.reader
}));

vi.mock('@/features/reader/composables/useReaderSettings', async () => {
  const actual = await vi.importActual<
    typeof import('@/features/reader/composables/useReaderSettings')
  >('@/features/reader/composables/useReaderSettings');
  return {
    ...actual,
    useReaderSettings: () => ({
      fontSize: ref(20),
      fontFamily: ref('system'),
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

vi.mock('@/composables/useWriteAccess', () => ({
  useWriteAccess: () => ({ writesEnabled: ref(false) })
}));

vi.mock('@/composables/setCoverFromPage', () => ({
  setCoverFromPage: vi.fn()
}));

vi.mock('@/composables/useDocumentTitle', () => ({
  useDocumentTitle: vi.fn()
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: 'book-1' }, query: {}, fullPath: '/reader/book-1' }),
  useRouter: () => router,
  onBeforeRouteLeave: vi.fn()
}));

const READER_PROPS = vi.hoisted(() => [
  'style',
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
  'isAtMaxFontSize'
]);

vi.mock('@/features/reader/components/DesktopReaderView.vue', () => ({
  default: defineComponent({
    props: READER_PROPS,
    emits: ['back', 'open-book-detail', 'open-chapter-modal', 'open-font-modal', 'previous-section', 'next-section'],
    setup(props, { emit }) {
      return () =>
        h('div', { class: 'desktop-reader' }, [
          Reflect.get(props, 'showBackNavigation')
            ? h('button', { class: 'reader-back-stub', onClick: () => emit('back') }, 'back')
            : null,
          h('button', { class: 'nav-prev', onClick: () => emit('previous-section') }, 'prev'),
          h('button', { class: 'nav-next', onClick: () => emit('next-section') }, 'next'),
          h('button', { class: 'open-chapter', onClick: () => emit('open-chapter-modal') }, 'chapters'),
          h('button', { class: 'open-book-detail', onClick: () => emit('open-book-detail') }, 'detail')
        ]);
    }
  })
}));

vi.mock('@/features/reader/components/MobileReaderView.vue', () => ({
  default: defineComponent({
    props: READER_PROPS,
    emits: ['back', 'open-book-detail'],
    setup(props, { emit }) {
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
    setup: () => () => h('div')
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
  reader.bookFormat.value = 'txt';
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
  ])('shows the generic back control in the non-standalone %s reader', async (_, mobile) => {
    runtime.mobilePresentation = mobile;
    const host = mount();
    await flush();

    expect(host.querySelector('.reader-back-stub')).not.toBeNull();
  });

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
  ])('opens book detail from the %s reader', async (_, mobile) => {
    runtime.mobilePresentation = mobile;
    const host = mount();
    await flush();

    host.querySelector<HTMLButtonElement>('.open-book-detail')?.click();

    expect(router.push).toHaveBeenCalledWith('/books/book-1');
  });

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

describe('ReaderView keyboard chapter navigation', () => {
  it('changes chapter with arrow keys when nothing is focused', async () => {
    mount();
    await flush();

    press('ArrowLeft');
    expect(reader.goPrevSection).toHaveBeenCalledTimes(1);

    press('ArrowRight');
    expect(reader.goNextSection).toHaveBeenCalledTimes(1);
  });

  it('still changes chapter when focus rests on a reader button', async () => {
    const host = mount();
    await flush();

    host.querySelector<HTMLButtonElement>('.nav-next')!.focus();
    expect(document.activeElement).toBeInstanceOf(HTMLButtonElement);

    press('ArrowRight');
    expect(reader.goNextSection).toHaveBeenCalledTimes(1);

    press('ArrowLeft');
    expect(reader.goPrevSection).toHaveBeenCalledTimes(1);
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


it('reverses comic arrow keys for rtl while retaining page boundaries', async () => {
  reader.bookFormat.value = 'images';
  reader.pageDirection.value = 'rtl';
  mount();
  await flush();
  press('ArrowLeft');
  expect(reader.goNextSection).toHaveBeenCalledOnce();
  press('ArrowRight');
  expect(reader.goPrevSection).toHaveBeenCalledOnce();
  reader.currentSectionIndex.value = 0;
  press('ArrowRight');
  expect(reader.goPrevSection).toHaveBeenCalledOnce();
  reader.currentSectionIndex.value = 2;
  press('ArrowLeft');
  expect(reader.goNextSection).toHaveBeenCalledOnce();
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
