// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenToSectionInput } from './epubPageInput';

const input = { onTap: vi.fn(), onSwipe: vi.fn() };
let frame: HTMLIFrameElement;
let doc: Document;

beforeEach(() => {
  vi.resetAllMocks();
  frame = document.createElement('iframe');
  document.body.append(frame);
  doc = frame.contentDocument!;
  doc.body.innerHTML = '<p>Text</p><a href="ch2.xhtml"><b>Link</b></a>';
  Object.defineProperty(doc.defaultView, 'innerWidth', { value: 2000 });
  frame.getBoundingClientRect = () => new DOMRect(-800, 50, 4000, 600);
  listenToSectionInput(doc, input);
});
afterEach(() => frame.remove());

const click = (selector: string) =>
  doc.querySelector(selector)!.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 500, clientY: 10, detail: 1 }));

function touch(selector: string, type: string, clientX: number): void {
  const point = { identifier: 1, clientX, clientY: 10 };
  const event = new Event(type, { bubbles: true });
  Object.assign(event, { touches: type === 'touchend' ? [] : [point], changedTouches: [point] });
  doc.querySelector(selector)!.dispatchEvent(event);
}

describe('listenToSectionInput', () => {
  it('reports a click where it lands outside the scrolled, zoomed frame', () => {
    click('p');
    expect(input.onTap).toHaveBeenCalledWith({ clientX: 200, clientY: 70 }, 1, false);
  });

  it('leaves links to the book', () => {
    click('b');
    touch('b', 'touchstart', 100);
    touch('b', 'touchend', 100);
    expect(input.onTap).not.toHaveBeenCalled();
  });

  it('reports one tap for a touch and the click the browser makes of it', () => {
    touch('p', 'touchstart', 500);
    touch('p', 'touchend', 500);
    click('p');
    expect(input.onTap).toHaveBeenCalledTimes(1);
  });

  it('reports the way a finger swipes, unless text is selected', () => {
    touch('p', 'touchstart', 500);
    touch('p', 'touchend', 400);
    expect(input.onSwipe).toHaveBeenCalledExactlyOnceWith('next');
    doc.getSelection()!.selectAllChildren(doc.body);
    touch('p', 'touchstart', 400);
    touch('p', 'touchend', 500);
    expect(input.onSwipe).toHaveBeenCalledTimes(1);
  });
});
