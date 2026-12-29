// @vitest-environment jsdom
import { defineComponent, h } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';
import { useDragAutoScroll } from './useDragAutoScroll';

describe('useDragAutoScroll', () => {
  let frames: FrameRequestCallback[] = [];

  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
    vi.stubGlobal('cancelAnimationFrame', () => {
      frames = [];
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  function runFrame(): void {
    frames.splice(0).forEach((run) => run(0));
  }

  function render(): { list: HTMLElement; row: HTMLElement } {
    const { host } = mount(
      defineComponent({
        setup() {
          const { onDragOver, onDragLeave, stop } = useDragAutoScroll();
          return () =>
            h('div', { onDragover: onDragOver, onDragleave: onDragLeave, onDrop: stop }, [
              h('div', { class: 'list', style: 'overflow-y: auto' }, [h('div', { class: 'row' })])
            ]);
        }
      })
    );
    const list = host.querySelector<HTMLElement>('.list')!;
    Object.defineProperties(list, { scrollHeight: { value: 2000 }, clientHeight: { value: 400 } });
    list.getBoundingClientRect = () => ({ top: 0, bottom: 400 }) as DOMRect;
    return { list, row: host.querySelector<HTMLElement>('.row')! };
  }

  function drag(target: HTMLElement, type: string, clientY: number): void {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientY }));
  }

  it('keeps scrolling while the pointer rests at the edge, until the drop', () => {
    const { list, row } = render();

    drag(row, 'dragover', 399);
    runFrame();
    const once = list.scrollTop;
    runFrame();
    expect(once).toBeGreaterThan(0);
    expect(list.scrollTop).toBeGreaterThan(once);

    drag(row, 'drop', 399);
    const dropped = list.scrollTop;
    runFrame();
    expect(list.scrollTop).toBe(dropped);
  });

  it('scrolls up at the top edge, faster the closer the pointer', () => {
    const { list, row } = render();
    list.scrollTop = 1000;

    drag(row, 'dragover', 40);
    runFrame();
    const slow = 1000 - list.scrollTop;
    drag(row, 'dragover', 1);
    runFrame();
    const fast = 1000 - slow - list.scrollTop;

    expect(slow).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(slow);
  });

  it('stops when the drag leaves the sidebar or moves off the edge', () => {
    const { list, row } = render();

    drag(row, 'dragover', 399);
    drag(row, 'dragleave', 399);
    runFrame();
    expect(list.scrollTop).toBe(0);

    drag(row, 'dragover', 399);
    drag(row, 'dragover', 200);
    runFrame();
    expect(list.scrollTop).toBe(0);
  });
});
