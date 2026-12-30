// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, reactive, ref } from 'vue';
import DesktopReaderView from './DesktopReaderView.vue';
import { setReadingMode } from '@/composables/usePageTurnPreference';
import { mount } from '#testing/mount';

const HINT_KEY = 'reader-desktop-controls-hint-seen';

const sections = ['One', 'Two', 'Three'].map((title, index) => ({
  index, title, startOffset: index * 10, endOffset: (index + 1) * 10, text: title
}));

function mountReader(overrides: { loading?: boolean; error?: string; saveError?: string } = {}) {
  const listeners = { onNextSection: vi.fn(), onPreviousSectionEnd: vi.fn(), onBack: vi.fn(), onJumpBack: vi.fn() };
  const props = reactive({
    bookId: 'book', title: 'Book', bookFormat: 'txt', sourceId: 'source', sections,
    currentSectionIndex: 1, currentSection: sections[1], progressPercent: 42, progressOffset: 13,
    totalOffset: 30, canJumpBack: true, canJumpForward: false, loading: false,
    error: '', saveError: '', showBackNavigation: true, isAtMinFontSize: false, isAtMaxFontSize: false,
    ...overrides
  });
  const view = ref<InstanceType<typeof DesktopReaderView> | null>(null);
  const { host } = mount(defineComponent({
    setup: () => () => h(DesktopReaderView, { ref: view, ...props, ...listeners })
  }));
  const page = host.querySelector<HTMLElement>('.reader-main')!;
  page.getBoundingClientRect = () => new DOMRect(100, 100, 400, 600);
  const click = (target: Element, clientX: number, detail = 1) =>
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY: 650, detail }));
  const toggle = host.querySelector<HTMLButtonElement>('.reader-toggle')!;
  const controls = host.querySelector<HTMLElement>('.reader-chrome')!;
  return { host, props, view, page, click, toggle, controls, ...listeners };
}

function select(isCollapsed: boolean): void {
  vi.spyOn(window, 'getSelection').mockReturnValue({ isCollapsed } as Selection);
}

async function expectExpanded(toggle: HTMLElement, expanded: boolean): Promise<void> {
  await nextTick();
  expect(toggle.getAttribute('aria-expanded')).toBe(String(expanded));
}

beforeEach(() => {
  localStorage.setItem(HINT_KEY, '1');
  setReadingMode('pages');
});

afterEach(() => {
  setReadingMode('scroll');
  localStorage.removeItem(HINT_KEY);
  vi.restoreAllMocks();
});

describe('DesktopReaderView click page turns', () => {
  it('turns by the left and right quarter of the page', () => {
    const { page, click, onNextSection, onPreviousSectionEnd } = mountReader();

    click(page, 480);
    expect(onNextSection).toHaveBeenCalledOnce();
    click(page, 120);
    expect(onPreviousSectionEnd).toHaveBeenCalledOnce();
  });

  it('does nothing at the sides while scrolling is the reading mode', async () => {
    const { page, click, toggle, onNextSection } = mountReader();
    setReadingMode('scroll');
    await nextTick();
    click(page, 480);

    expect(onNextSection).not.toHaveBeenCalled();
    await expectExpanded(toggle, false);
  });

  it('ignores the click that ends a text selection', () => {
    const { page, click, onNextSection } = mountReader();
    select(false);
    click(page, 480);

    expect(onNextSection).not.toHaveBeenCalled();
  });

  it('leaves links to themselves', () => {
    const { page, click, onNextSection } = mountReader();
    const link = document.createElement('a');
    page.append(link);
    click(link, 480);

    expect(onNextSection).not.toHaveBeenCalled();
  });
});

describe('DesktopReaderView controls', () => {
  it('starts with only the chapter title and progress around the text', () => {
    const { host, toggle, controls } = mountReader();

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(controls.id);
    expect(controls.style.display).toBe('none');
    expect(host.querySelector('.reader-corner')!.textContent).toBe('TwoProgress: 42%');
  });

  it.each(['scroll', 'pages'] as const)('toggles from the center of the page in %s mode', async (mode) => {
    setReadingMode(mode);
    const { page, click, toggle, onNextSection } = mountReader();

    click(page, 300);
    await expectExpanded(toggle, true);
    click(page, 300);
    await expectExpanded(toggle, false);
    expect(onNextSection).not.toHaveBeenCalled();
  });

  it.each(['a', 'img'])('ignores a click on an <%s> in the center', async (tag) => {
    const { page, click, toggle } = mountReader();
    const target = document.createElement(tag);
    page.append(target);
    click(target, 300);

    await expectExpanded(toggle, false);
  });

  it('ignores the center click that ends a text selection', async () => {
    const { page, click, toggle } = mountReader();
    select(false);
    click(page, 300);

    await expectExpanded(toggle, false);
  });

  it.each([false, true])('is unchanged by a double-click that selects a word (open: %s)', async (open) => {
    const { page, click, toggle } = mountReader();
    if (open) toggle.click();
    select(true);
    click(page, 300, 1);
    select(false);
    click(page, 300, 2);

    await expectExpanded(toggle, open);
  });

  it('opens from the keyboard button and keeps a control in use open', async () => {
    const { host, toggle, onBack, onNextSection } = mountReader();
    toggle.click();
    await expectExpanded(toggle, true);

    host.querySelector<HTMLButtonElement>('.reader-back')!.click();
    host.querySelector<HTMLButtonElement>('.reader-nav-button:last-child')!.click();
    expect(onBack).toHaveBeenCalledOnce();
    expect(onNextSection).toHaveBeenCalledOnce();
    await expectExpanded(toggle, true);
  });

  it('names the chapter buttons and position', async () => {
    const { host, props } = mountReader();
    const labels = () => [...host.querySelectorAll('.reader-nav-button')].map((button) => button.textContent!.trim());

    expect(labels()).toEqual(['Previous chapter', 'Next chapter']);
    expect(host.querySelector('.reader-nav-center strong')!.textContent).toBe('Chapter 2 / 3');

    Object.assign(props, { hasNextBook: true, currentSectionIndex: 2, currentSection: sections[2] });
    await nextTick();
    expect(labels()).toEqual(['Previous chapter', 'Next book']);
  });

  it('keeps the progress bar with the controls', () => {
    const { host, controls, onJumpBack } = mountReader();
    expect(controls.contains(host.querySelector('[role="slider"]'))).toBe(true);
    host.querySelector<HTMLButtonElement>('.reader-seek-button')!.click();

    expect(onJumpBack).toHaveBeenCalledOnce();
  });

  it('closes on request and hands focus back to the keyboard button', async () => {
    const { host, view, toggle } = mountReader();
    expect(view.value!.closeControls()).toBe(false);
    toggle.click();
    await nextTick();
    host.querySelector<HTMLButtonElement>('.reader-back')!.focus();

    expect(view.value!.closeControls()).toBe(true);
    await expectExpanded(toggle, false);
    expect(document.activeElement).toBe(toggle);
  });

  it.each([{ loading: true }, { error: 'broken' }])('stays shown for %o', async (state) => {
    const { view, toggle, controls } = mountReader(state);
    expect(controls.style.display).toBe('');
    toggle.click();

    await expectExpanded(toggle, true);
    expect(view.value!.closeControls()).toBe(false);
  });

  it('hides once loaded, unless a control has focus', async () => {
    const idle = mountReader({ loading: true });
    idle.props.loading = false;
    await expectExpanded(idle.toggle, false);

    const focused = mountReader({ loading: true });
    focused.host.querySelector<HTMLButtonElement>('.reader-back')!.focus();
    focused.props.loading = false;
    await expectExpanded(focused.toggle, true);
  });

  it('starts the next book with the controls hidden', async () => {
    const { props, toggle } = mountReader();
    toggle.click();
    await expectExpanded(toggle, true);
    props.bookId = 'next';

    await expectExpanded(toggle, false);
  });

  it('shows a failed progress save outside the controls', () => {
    const { host, controls } = mountReader({ saveError: 'disk full' });
    const warning = host.querySelector('.reader-save-warning')!;

    expect(warning.textContent).toContain('could not be saved');
    expect(controls.contains(warning)).toBe(false);
  });

  it('explains the controls once, after the book has loaded', async () => {
    localStorage.removeItem(HINT_KEY);
    const { host, props } = mountReader({ loading: true });
    expect(host.querySelector('.reader-hint')).toBeNull();
    props.loading = false;
    await nextTick();
    await nextTick();
    expect(host.querySelector('.reader-hint')!.textContent).toContain('Click the center');

    const again = mountReader();
    await nextTick();
    expect(again.host.querySelector('.reader-hint')).toBeNull();
  });
});
