// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { mount } from '#testing/mount';
import { useSearchShortcut } from './useSearchShortcut';

const Host = defineComponent({
  setup() {
    const input = ref<HTMLInputElement | null>(null);
    useSearchShortcut(input);
    return () => h('input', { ref: input, id: 'search' });
  }
});

const extras: HTMLElement[] = [];

function append(html: string): HTMLElement {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  document.body.append(holder);
  extras.push(holder);
  return holder.firstElementChild as HTMLElement;
}

function press(init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true, ...init });
  (document.activeElement ?? document.body).dispatchEvent(event);
  return event;
}

function searchFocused(): boolean {
  return document.activeElement?.id === 'search';
}

afterEach(() => {
  extras.splice(0).forEach((element) => element.remove());
});

describe('useSearchShortcut', () => {
  it('focuses the search box and swallows the slash', () => {
    mount(Host);
    expect(press().defaultPrevented).toBe(true);
    expect(searchFocused()).toBe(true);
  });

  it('lets a slash through once the search box has focus', () => {
    mount(Host);
    press();
    expect(press().defaultPrevented).toBe(false);
  });

  it.each([
    '<input>',
    '<textarea></textarea>',
    '<select></select>',
    '<div contenteditable="true" tabindex="0"></div>'
  ])('leaves the slash to a focused %s', (html) => {
    mount(Host);
    append(html).focus();
    expect(press().defaultPrevented).toBe(false);
    expect(searchFocused()).toBe(false);
  });

  it.each(['dialog', 'alertdialog', 'menu', 'listbox'])('does nothing while a %s is open', (role) => {
    mount(Host);
    append(`<div role="${role}"></div>`);
    expect(press().defaultPrevented).toBe(false);
    expect(searchFocused()).toBe(false);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }, { key: 'a' }])(
    'ignores %o',
    (init) => {
      mount(Host);
      expect(press(init).defaultPrevented).toBe(false);
      expect(searchFocused()).toBe(false);
    }
  );
});
