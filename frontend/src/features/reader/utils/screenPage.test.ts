/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCutLineClip, clipCutLine, turnScreenPage } from './screenPage';

interface Line {
  top: number;
  bottom: number;
}

function rect(top: number, bottom: number): DOMRect {
  return { top, bottom, left: 0, right: 400, width: 400, height: bottom - top, x: 0, y: top } as DOMRect;
}

function page(scrollTop: number, lines: Line[] = [], zoom = 1): HTMLElement {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  Object.defineProperty(el, 'scrollHeight', { value: 2000 });
  Object.defineProperty(el, 'offsetHeight', { value: 636 });
  el.getBoundingClientRect = () => rect(0, 636 * zoom);
  el.scrollTop = scrollTop;
  if (lines.length > 0) {
    const paragraph = document.createElement('p');
    paragraph.textContent = 'text';
    paragraph.getBoundingClientRect = () => rect(lines[0].top, lines[lines.length - 1].bottom);
    el.append(paragraph);
    vi.spyOn(document, 'createRange').mockReturnValue({
      selectNodeContents: () => undefined,
      getClientRects: () => lines.map((line) => rect(line.top, line.bottom))
    } as unknown as Range);
  }
  return el;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('turnScreenPage', () => {
  it('moves forward one screen when no line is cut at the bottom', () => {
    const el = page(0);

    expect(turnScreenPage(el, 'next')).toBe(true);
    expect(el.scrollTop).toBe(600);
  });

  it('starts the next page at the line cut by the bottom edge', () => {
    const el = page(0, [{ top: 540, bottom: 565 }, { top: 580, bottom: 605 }]);

    turnScreenPage(el, 'next');

    expect(el.scrollTop).toBe(580);
  });

  it('measures the cut line in unzoomed pixels under app zoom', () => {
    const el = page(0, [{ top: 870, bottom: 907 }], 1.5);

    turnScreenPage(el, 'next');

    expect(el.scrollTop).toBe(580);
  });

  it('steps a full screen when the only cut line is in the top half', () => {
    const el = page(0, [{ top: 100, bottom: 700 }]);

    turnScreenPage(el, 'next');

    expect(el.scrollTop).toBe(600);
  });

  it('stops at the bottom of the chapter', () => {
    const el = page(1400);

    expect(turnScreenPage(el, 'next')).toBe(false);
    expect(el.scrollTop).toBe(1400);
  });

  it('clamps the last page to the bottom', () => {
    const el = page(1000);

    expect(turnScreenPage(el, 'next')).toBe(true);
    expect(el.scrollTop).toBe(1400);
  });

  it('moves back one screen and stops at the top', () => {
    const el = page(900);

    expect(turnScreenPage(el, 'previous')).toBe(true);
    expect(el.scrollTop).toBe(300);
    expect(turnScreenPage(el, 'previous')).toBe(true);
    expect(el.scrollTop).toBe(0);
    expect(turnScreenPage(el, 'previous')).toBe(false);
  });
});

describe('clipCutLine', () => {
  it('hides the line cut by the bottom edge', () => {
    const el = page(0, [{ top: 580, bottom: 605 }]);

    clipCutLine(el);

    expect(el.style.getPropertyValue('--reader-page-clip')).toBe('56px');
    expect(el.style.getPropertyValue('--reader-page-clip-top')).toBe('0px');
  });

  it('clips in unzoomed pixels under app zoom', () => {
    const el = page(0, [{ top: 870, bottom: 907 }], 1.5);

    clipCutLine(el);

    expect(el.style.getPropertyValue('--reader-page-clip')).toBe('56px');
  });

  it('hides a sliver of a line cut by the top edge', () => {
    const el = page(0, [{ top: -20, bottom: 2 }]);

    clipCutLine(el);

    expect(el.style.getPropertyValue('--reader-page-clip-top')).toBe('2px');
  });

  it('keeps a line that is mostly on screen at the top', () => {
    const el = page(0, [{ top: -3, bottom: 22 }]);

    clipCutLine(el);

    expect(el.style.getPropertyValue('--reader-page-clip-top')).toBe('0px');
  });

  it('removes the clip when paging is turned off', () => {
    const el = page(0, [{ top: 580, bottom: 605 }]);
    clipCutLine(el);

    clearCutLineClip(el);

    expect(el.getAttribute('style') ?? '').toBe('');
  });
});
