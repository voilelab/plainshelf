// @vitest-environment jsdom
import { createApp, h, nextTick, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MobileReaderView from './MobileReaderView.vue';
import type { ReaderSection } from '@/types/book';
import { setAnimatePageTurns, setReadingMode } from '@/composables/usePageTurnPreference';

const readerContent = vi.hoisted(() => ({ el: null as HTMLDivElement | null }));

vi.mock('@/features/reader/components/ReaderContent.vue', async () => {
  const { defineComponent, onMounted } = await import('vue');
  return {
    default: defineComponent({
      name: 'ReaderContentStub',
      emits: ['ready'],
      setup(_props, { emit }) {
        onMounted(() => emit('ready', readerContent.el));
        return () => null;
      }
    })
  };
});

const HINT_KEY = 'reader-mobile-gesture-hint-seen';
const HINT_TEXT = 'Tap the center for controls · Swipe left or right to change chapters';

function section(index: number, title: string): ReaderSection {
  return { index, startOffset: 0, endOffset: title.length, title, text: title };
}

let app: App | null = null;
let host: HTMLElement | null = null;

const emitted: string[] = [];

function mount(currentSectionIndex = 0, showBackNavigation = false): HTMLElement {
  host = document.createElement('div');
  document.body.append(host);
  const sections = [section(0, 'A'), section(1, 'B')];
  app = createApp({
    setup: () => () =>
      h(MobileReaderView, {
        bookId: 'book-1',
        title: 'Book',
        bookFormat: 'txt',
        sourceId: 'source-1',
        sections,
        currentSectionIndex,
        currentSection: sections[currentSectionIndex],
        progressPercent: 0,
        progressOffset: 0,
        totalOffset: 2,
        canJumpBack: false,
        canJumpForward: false,
        loading: false,
        error: '',
        saveError: '',
        showBackNavigation,
        isAtMinFontSize: false,
        isAtMaxFontSize: false,
        onPreviousSection: () => emitted.push('previousSection'),
        onPreviousSectionEnd: () => emitted.push('previousSectionEnd'),
        onNextSection: () => emitted.push('nextSection'),
        onOpenBookDetail: () => emitted.push('openBookDetail')
      })
  });
  app.mount(host);
  return host;
}

function visibleHint(root: HTMLElement): HTMLElement | null {
  return root.querySelector('.mobile-reader-hint:not(.reader-message-leave-active)');
}

function helpButton(root: HTMLElement): HTMLButtonElement {
  const button = root.querySelector<HTMLButtonElement>('.mobile-reader-help-tool');
  if (!button) throw new Error('help button is not rendered');
  return button;
}

function pointerEvent(type: string, clientX = 200, clientY = 400): MouseEvent {
  const event = new MouseEvent(type, { clientX, clientY, button: 0 });
  return Object.assign(event, { pointerId: 1, pointerType: 'mouse', isPrimary: true });
}

function readerPage(root: HTMLElement): HTMLElement {
  const page = root.querySelector<HTMLElement>('.mobile-reader-page');
  if (!page) throw new Error('reader page is not rendered');
  page.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 800, bottom: 800 }) as DOMRect;
  return page;
}

async function swipe(root: HTMLElement, direction: 'next' | 'previous'): Promise<void> {
  const page = readerPage(root);
  const [from, to] = direction === 'next' ? [300, 180] : [180, 300];
  page.dispatchEvent(pointerEvent('pointerdown', from));
  page.dispatchEvent(pointerEvent('pointerup', to));
  await nextTick();
}

function visibleToolbar(root: HTMLElement): HTMLElement | null {
  return root.querySelector('.mobile-reader-toolbar:not(.reader-chrome-leave-active)');
}

function boundaryMessage(root: HTMLElement): string {
  return root.querySelector('.mobile-reader-live')?.textContent?.trim() ?? '';
}

async function openChrome(root: HTMLElement): Promise<void> {
  const page = readerPage(root);
  page.dispatchEvent(pointerEvent('pointerdown'));
  page.dispatchEvent(pointerEvent('pointerup'));
  await nextTick();
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  emitted.length = 0;
  readerContent.el = null;
  setReadingMode('scroll');
});

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
  vi.useRealTimers();
});

describe('MobileReaderView gesture hint', () => {
  it('shows the hint on the first open and marks it seen', async () => {
    const root = mount();
    await nextTick();

    expect(visibleHint(root)?.textContent?.trim()).toBe(HINT_TEXT);
    expect(window.localStorage.getItem(HINT_KEY)).toBe('1');
  });

  it('does not show the hint automatically once it has been seen', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();
    await nextTick();

    expect(visibleHint(root)).toBeNull();
  });

  it('recalls the hint from the toolbar after it has been seen', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();
    await openChrome(root);

    helpButton(root).click();
    await nextTick();

    expect(visibleHint(root)?.textContent?.trim()).toBe(HINT_TEXT);
    expect(visibleHint(root)?.classList.contains('mobile-reader-hint-above-chrome')).toBe(true);
  });

  it('dismisses a recalled hint on the same timer as the first one', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();
    await openChrome(root);

    helpButton(root).click();
    await nextTick();
    vi.advanceTimersByTime(3_900);
    await nextTick();
    expect(visibleHint(root)).not.toBeNull();

    vi.advanceTimersByTime(200);
    await nextTick();
    expect(visibleHint(root)).toBeNull();
  });

  it('restarts the timer instead of stacking one per press', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();
    await openChrome(root);

    helpButton(root).click();
    await nextTick();
    vi.advanceTimersByTime(3_000);
    helpButton(root).click();
    await nextTick();

    vi.advanceTimersByTime(1_100);
    await nextTick();
    expect(visibleHint(root)).not.toBeNull();

    vi.advanceTimersByTime(3_000);
    await nextTick();
    expect(visibleHint(root)).toBeNull();
  });

  it('keeps every toolbar control reachable beside the new button', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();
    await openChrome(root);

    const labels = [...root.querySelectorAll('.mobile-reader-toolbar .mobile-reader-tool')].map(
      (button) => button.getAttribute('aria-label')
    );
    expect(labels).toEqual([
      'Decrease font size',
      'Increase font size',
      'Choose reading font, theme and layout',
      'Show chapters',
      'Show reading gestures'
    ]);
  });

  it('offers book detail when the library is reachable', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount(0, true);
    await openChrome(root);

    const button = root.querySelector<HTMLButtonElement>(
      '.mobile-reader-toolbar [aria-label="Book details"]'
    );
    button?.click();

    expect(emitted).toEqual(['openBookDetail']);
  });
});

describe('MobileReaderView chrome', () => {
  it('stays out of the way until a centre tap asks for it', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();
    await nextTick();
    expect(visibleToolbar(root)).toBeNull();

    await openChrome(root);
    expect(visibleToolbar(root)).not.toBeNull();
  });

  it('shows the progress bar with the chrome and does not turn the page when it is dragged', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();
    await nextTick();
    expect(root.querySelector('[role="slider"]')).toBeNull();

    await openChrome(root);
    const bar = root.querySelector<HTMLElement>('[role="slider"]')!;
    bar.setPointerCapture = vi.fn();
    bar.dispatchEvent(pointerEvent('pointerdown', 300));
    bar.dispatchEvent(pointerEvent('pointerup', 180));
    await nextTick();

    expect(emitted).toEqual([]);
    expect(visibleToolbar(root)).not.toBeNull();
  });

  it('puts the chrome away again on the next tap', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();
    await openChrome(root);
    expect(visibleToolbar(root)).not.toBeNull();

    await openChrome(root);
    expect(visibleToolbar(root)).toBeNull();
  });

  it('keeps the chrome up when the hint timer fires under it', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();
    await openChrome(root);
    helpButton(root).click();
    await nextTick();
    expect(visibleHint(root)).not.toBeNull();

    vi.advanceTimersByTime(4_100);
    await nextTick();

    expect(visibleHint(root)).toBeNull();
    expect(visibleToolbar(root)).not.toBeNull();
  });
});

describe('MobileReaderView chapter boundaries', () => {
  it('shows the position as a chapter count', async () => {
    const root = mount(1);
    await openChrome(root);

    expect(root.querySelector('.mobile-reader-chapter span')!.textContent).toBe('Chapter 2 / 2');
  });

  it('turns the page when there is a page to turn to', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount();

    await swipe(root, 'next');

    expect(emitted).toEqual(['nextSection']);
    expect(boundaryMessage(root)).toBe('');
  });

  it('says so instead of turning back past the first chapter', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount(0);

    await swipe(root, 'previous');

    expect(emitted).toEqual([]);
    expect(boundaryMessage(root)).toBe('You are at the first chapter');
  });

  it('says so instead of turning on past the last chapter', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount(1);

    await swipe(root, 'next');

    expect(emitted).toEqual([]);
    expect(boundaryMessage(root)).toBe('You are at the last chapter');
  });

  it('brings the end-of-book card into view instead of announcing the last chapter', async () => {
    window.localStorage.setItem(HINT_KEY, '1');
    const root = mount(1);
    const card = document.createElement('section');
    card.dataset.seriesEnd = '';
    card.scrollIntoView = vi.fn();
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ bottom: 2000 } as DOMRect);
    readerPage(root).append(card);

    await swipe(root, 'next');

    expect(card.scrollIntoView).toHaveBeenCalledOnce();
    expect(emitted).toEqual([]);
    expect(boundaryMessage(root)).toBe('');
  });
});


describe('MobileReaderView page turn animation', () => {
  const animate = vi.fn(() => ({ id: '', cancel: vi.fn() }));

  beforeEach(() => {
    window.localStorage.setItem(HINT_KEY, '1');
    animate.mockClear();
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    setAnimatePageTurns(true);
  });

  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    vi.unstubAllGlobals();
    setAnimatePageTurns(true);
  });

  function enteringOffset(): unknown {
    const calls = animate.mock.calls as unknown as [Keyframe[]][];
    return calls[0][0][0].transform;
  }

  it('slides the next chapter in from the right', async () => {
    const root = mount(0);

    await swipe(root, 'next');

    expect(animate).toHaveBeenCalledOnce();
    expect(animate.mock.contexts[0]).toBe(root.querySelector('.mobile-reader-document'));
    expect(enteringOffset()).toBe('translateX(32%)');
  });

  it('slides the previous chapter in from the left', async () => {
    const root = mount(1);

    await swipe(root, 'previous');

    expect(enteringOffset()).toBe('translateX(-32%)');
  });

  it('turns without animating when the preference is off', async () => {
    setAnimatePageTurns(false);
    const root = mount(0);

    await swipe(root, 'next');

    expect(emitted).toEqual(['nextSection']);
    expect(animate).not.toHaveBeenCalled();
  });

  it('does not animate a refused turn at a chapter boundary', async () => {
    const root = mount(0);

    await swipe(root, 'previous');

    expect(animate).not.toHaveBeenCalled();
  });
});

function scrollableContent(scrollTop: number): HTMLDivElement {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  Object.defineProperty(el, 'scrollHeight', { value: 1800 });
  el.scrollTop = scrollTop;
  return el;
}

async function tap(root: HTMLElement, clientX: number): Promise<void> {
  const page = readerPage(root);
  page.dispatchEvent(pointerEvent('pointerdown', clientX));
  page.dispatchEvent(pointerEvent('pointerup', clientX));
  await nextTick();
}

describe('MobileReaderView page mode', () => {
  beforeEach(() => {
    window.localStorage.setItem(HINT_KEY, '1');
    setAnimatePageTurns(false);
  });

  it('moves a screen forward on a right-side tap without changing chapter', async () => {
    setReadingMode('pages');
    readerContent.el = scrollableContent(0);
    const root = mount();
    await nextTick();

    await tap(root, 380);

    expect(readerContent.el.scrollTop).toBe(600);
    expect(emitted).toEqual([]);
  });

  it('moves a screen back on a swipe right', async () => {
    setReadingMode('pages');
    readerContent.el = scrollableContent(900);
    const root = mount(1);
    await nextTick();

    await swipe(root, 'previous');

    expect(readerContent.el.scrollTop).toBe(300);
    expect(emitted).toEqual([]);
  });

  it('opens the previous chapter at its end from the top of a chapter', async () => {
    setReadingMode('pages');
    readerContent.el = scrollableContent(0);
    const root = mount(1);
    await nextTick();

    await tap(root, 20);

    expect(emitted).toEqual(['previousSectionEnd']);
  });

  it('opens the next chapter from the bottom of a chapter', async () => {
    setReadingMode('pages');
    readerContent.el = scrollableContent(1200);
    const root = mount(0);
    await nextTick();

    await swipe(root, 'next');

    expect(emitted).toEqual(['nextSection']);
  });

  it('still toggles the chrome on a centre tap', async () => {
    setReadingMode('pages');
    readerContent.el = scrollableContent(0);
    const root = mount();
    await nextTick();

    await tap(root, 200);

    expect(visibleToolbar(root)).not.toBeNull();
    expect(readerContent.el.scrollTop).toBe(0);
  });

  it('ignores side taps while scrolling', async () => {
    readerContent.el = scrollableContent(0);
    const root = mount();
    await nextTick();

    await tap(root, 380);

    expect(readerContent.el.scrollTop).toBe(0);
    expect(emitted).toEqual([]);
  });

  it('names the page gestures in the hint', async () => {
    setReadingMode('pages');
    window.localStorage.removeItem(HINT_KEY);
    const root = mount();
    await nextTick();

    expect(visibleHint(root)?.textContent?.trim())
      .toBe('Tap the center for controls · Tap the sides or swipe to turn pages');
  });
});
