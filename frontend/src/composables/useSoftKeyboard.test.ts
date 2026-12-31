// @vitest-environment jsdom
import { defineComponent, h, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';
import { useSoftKeyboard } from './useSoftKeyboard';

const original = { width: window.innerWidth, height: window.innerHeight };

function resize(width: number, height: number): void {
  window.innerWidth = width;
  window.innerHeight = height;
  window.dispatchEvent(new Event('resize'));
}

function track(enabled = true): Readonly<Ref<boolean>> {
  let open!: Readonly<Ref<boolean>>;
  mount(
    defineComponent({
      setup() {
        open = useSoftKeyboard(enabled);
        return () => h('div', [h('input', { type: 'url' }), h('input', { type: 'checkbox' }), h('button')]);
      }
    })
  );
  return open;
}

function focus(selector: string): void {
  document.querySelector<HTMLElement>(selector)!.focus();
}

beforeEach(() => {
  vi.useFakeTimers();
  resize(390, 780);
});

afterEach(() => {
  vi.useRealTimers();
  resize(original.width, original.height);
});

describe('useSoftKeyboard', () => {
  it('opens when a focused field loses window height, and closes when it returns', () => {
    const open = track();
    focus('[type=url]');
    expect(open.value).toBe(false);
    resize(390, 430);
    expect(open.value).toBe(true);
    resize(390, 780);
    expect(open.value).toBe(false);
  });

  it('ignores a shrink without a text field', () => {
    const open = track();
    focus('[type=checkbox]');
    resize(390, 430);
    expect(open.value).toBe(false);
  });

  it('stays closed when it is not enabled', () => {
    const open = track(false);
    focus('[type=url]');
    resize(390, 430);
    expect(open.value).toBe(false);
  });

  it('stays open through a tap on a button, then settles once focus has left', () => {
    const open = track();
    focus('[type=url]');
    resize(390, 430);
    focus('button');
    expect(open.value).toBe(true);
    vi.advanceTimersByTime(500);
    expect(open.value).toBe(false);
  });

  it('survives a rotation while open, and treats a rotation alone as closed', () => {
    const open = track();
    resize(780, 390);
    expect(open.value).toBe(false);
    focus('[type=url]');
    resize(780, 200);
    expect(open.value).toBe(true);
    resize(390, 430);
    expect(open.value).toBe(true);
    resize(390, 780);
    expect(open.value).toBe(false);
  });
});
