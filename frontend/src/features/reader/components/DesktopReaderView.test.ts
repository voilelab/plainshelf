// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import DesktopReaderView from './DesktopReaderView.vue';
import { setReadingMode } from '@/composables/usePageTurnPreference';
import { mount } from '#testing/mount';

const sections = ['One', 'Two', 'Three'].map((title, index) => ({
  index, title, startOffset: index * 10, endOffset: (index + 1) * 10, text: title
}));

function mountReader() {
  const listeners = { onNextSection: vi.fn(), onPreviousSectionEnd: vi.fn() };
  const { host } = mount(DesktopReaderView, {
    props: {
      bookId: 'book', title: 'Book', bookFormat: 'txt', sourceId: 'source', sections,
      currentSectionIndex: 1, currentSection: sections[1], progressPercent: 0, loading: false,
      error: '', saveError: '', showBackNavigation: true, isAtMinFontSize: false, isAtMaxFontSize: false,
      ...listeners
    }
  });
  const content = host.querySelector<HTMLElement>('.reader-content')!;
  content.getBoundingClientRect = () => new DOMRect(100, 100, 400, 600);
  const click = (target: Element, clientX: number, clientY: number) =>
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY }));
  return { host, content, click, ...listeners };
}

beforeEach(() => setReadingMode('pages'));

afterEach(() => {
  setReadingMode('scroll');
  vi.restoreAllMocks();
});

describe('DesktopReaderView click page turns', () => {
  it('turns by the left and right quarter, and not from the center', () => {
    const { content, click, onNextSection, onPreviousSectionEnd } = mountReader();

    click(content, 300, 650);
    expect(onNextSection).not.toHaveBeenCalled();
    expect(onPreviousSectionEnd).not.toHaveBeenCalled();

    click(content, 480, 650);
    expect(onNextSection).toHaveBeenCalledOnce();
    click(content, 120, 650);
    expect(onPreviousSectionEnd).toHaveBeenCalledOnce();
  });

  it('turns from the strip clipped off the content, which hit-tests as the page', () => {
    const { host, click, onNextSection } = mountReader();
    click(host.querySelector('.reader-document')!, 480, 695);

    expect(onNextSection).toHaveBeenCalledOnce();
  });

  it('ignores clicks on the page outside the content box', () => {
    const { host, click, onNextSection } = mountReader();
    click(host.querySelector('.reader-nav-center')!, 480, 80);
    click(host.querySelector('.reader-document')!, 510, 400);

    expect(onNextSection).not.toHaveBeenCalled();
  });

  it('ignores clicks while scrolling is the reading mode', async () => {
    const { content, click, onNextSection } = mountReader();
    setReadingMode('scroll');
    await nextTick();
    click(content, 480, 650);

    expect(onNextSection).not.toHaveBeenCalled();
  });

  it('ignores the click that ends a text selection', () => {
    const { content, click, onNextSection } = mountReader();
    vi.spyOn(window, 'getSelection').mockReturnValue({ isCollapsed: false } as Selection);
    click(content, 480, 650);

    expect(onNextSection).not.toHaveBeenCalled();
  });

  it('leaves links to themselves', () => {
    const { content, click, onNextSection } = mountReader();
    const link = document.createElement('a');
    content.append(link);
    click(link, 480, 650);

    expect(onNextSection).not.toHaveBeenCalled();
  });
});
