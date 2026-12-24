// @vitest-environment jsdom
import { createApp, h, nextTick, reactive, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReaderSection } from '@/types/book';
import ReaderProgressBar from './ReaderProgressBar.vue';

let app: App | null = null;
let events: unknown[][] = [];

function sections(...titles: string[]): ReaderSection[] {
  return titles.map((title, index) => ({
    index,
    startOffset: index * 100,
    endOffset: (index + 1) * 100,
    title,
    text: ''
  }));
}

function mount(list = sections('One', 'Two', 'Three', 'Four')) {
  const host = document.createElement('div');
  document.body.append(host);
  const props = reactive({
    sections: list,
    offset: 200,
    total: list.length * 100,
    canJumpBack: false,
    canJumpForward: false
  });
  app = createApp({
    setup: () => () => h(ReaderProgressBar, {
      ...props,
      onJump: (...args: unknown[]) => events.push(['jump', ...args]),
      onJumpBack: () => events.push(['back']),
      onJumpForward: () => events.push(['forward'])
    })
  });
  app.mount(host);
  const bar = host.querySelector<HTMLElement>('[role="slider"]')!;
  bar.setPointerCapture = vi.fn();
  host.querySelector<HTMLElement>('.reader-seek-track')!.getBoundingClientRect = () =>
    ({ left: 0, width: 200 }) as DOMRect;
  return { host, bar, props };
}

async function pointer(bar: HTMLElement, type: string, clientX = 0): Promise<void> {
  const event = new MouseEvent(type, { clientX, bubbles: true });
  Object.assign(event, { pointerId: 1, isPrimary: true });
  bar.dispatchEvent(event);
  await nextTick();
}

async function key(bar: HTMLElement, type: string, name: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> {
  const event = new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true, ...init });
  bar.dispatchEvent(event);
  await nextTick();
  return event;
}

beforeEach(() => {
  events = [];
});

afterEach(() => {
  app?.unmount();
  app = null;
  document.body.innerHTML = '';
});

describe('ReaderProgressBar', () => {
  it('names the position and marks chapters', () => {
    const { host, bar } = mount();
    expect(bar.getAttribute('aria-label')).toBe('Position in the book');
    expect(bar.getAttribute('aria-valuenow')).toBe('50');
    expect(bar.getAttribute('aria-valuetext')).toBe('Three · 50%');
    expect(host.querySelectorAll('.reader-seek-tick')).toHaveLength(3);
  });

  it('shows only the percentage in a book without chapters', () => {
    const { host, bar } = mount(sections('Part 1'));
    expect(host.querySelectorAll('.reader-seek-tick')).toHaveLength(0);
    expect(bar.getAttribute('aria-valuetext')).toBe('100%');
  });

  it('previews while dragging and jumps on release', async () => {
    const { host, bar } = mount();
    await pointer(bar, 'pointerdown', 100);
    await pointer(bar, 'pointermove', 60);
    expect(host.querySelector('.reader-seek-preview')?.textContent).toBe('Two · 30%');
    expect(events).toEqual([]);

    await pointer(bar, 'pointerup', 60);
    expect(events).toEqual([['jump', 120, false]]);
    expect(host.querySelector('.reader-seek-preview')).toBeNull();
  });

  it.each([
    ['Escape', (bar: HTMLElement) => key(bar, 'keydown', 'Escape')],
    ['a cancelled pointer', (bar: HTMLElement) => pointer(bar, 'pointercancel')]
  ])('stays put when %s ends the drag', async (_, end) => {
    const { bar } = mount();
    await pointer(bar, 'pointerdown', 60);
    await end(bar);
    await pointer(bar, 'pointerup', 60);
    expect(events).toEqual([]);
    expect(bar.getAttribute('aria-valuenow')).toBe('50');
  });

  it('moves by keyboard and jumps once the key is released', async () => {
    const { bar } = mount();
    const outside = vi.fn();
    document.addEventListener('keydown', outside);
    await key(bar, 'keydown', 'ArrowRight');
    await key(bar, 'keydown', 'ArrowRight');
    await key(bar, 'keydown', 'PageUp');
    expect(bar.getAttribute('aria-valuenow')).toBe('62');
    expect(events).toEqual([]);

    await key(bar, 'keyup', 'PageUp');
    expect(events).toEqual([['jump', 248, true]]);
    expect(outside).not.toHaveBeenCalled();

    const alt = await key(bar, 'keydown', 'ArrowLeft', { altKey: true });
    expect(alt.defaultPrevented).toBe(false);
    expect(outside).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', outside);
  });

  it('offers back and forward only when there is somewhere to go', async () => {
    const { host, props } = mount();
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('button')];
    expect(buttons.map((button) => button.disabled)).toEqual([true, true]);

    props.canJumpBack = true;
    props.canJumpForward = true;
    await nextTick();
    buttons.forEach((button) => button.click());
    expect(events).toEqual([['back'], ['forward']]);
  });
});
