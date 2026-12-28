// @vitest-environment jsdom

import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import { createRouter, createWebHistory, RouterView, type Router } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePageScroll } from './usePageScroll';

let grow: () => void = () => undefined;
let maxTop = 0;
let top = 0;
let app: App | null = null;
let router: Router;

const Main = defineComponent({
  setup() {
    const container = ref<HTMLElement | null>(null);
    const content = ref<HTMLElement | null>(null);
    usePageScroll(container, content);
    return () => h('div', { ref: container, class: 'scroller' }, h('div', { ref: content }, h(RouterView)));
  }
});
const Page = defineComponent({ render: () => null });

function contentHeight(next: number): void {
  maxTop = next;
  top = Math.min(top, maxTop);
  grow();
}

beforeEach(async () => {
  top = 0;
  maxTop = 1000;
  grow = () => undefined;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { grow = callback; }
    observe() {}
    disconnect() { grow = () => undefined; }
  });
  vi.spyOn(HTMLElement.prototype, 'scrollTop', 'get').mockImplementation(() => top);
  vi.spyOn(HTMLElement.prototype, 'scrollTop', 'set').mockImplementation((value: number) => {
    top = Math.min(value, maxTop);
  });

  window.history.replaceState(null, '', '/books');
  router = createRouter({
    history: createWebHistory(),
    routes: [
      { path: '/', component: Main, children: [{ path: 'books', component: Page }, { path: 'books/:id', component: Page }] },
      { path: '/reader', component: Page }
    ]
  });
  app = createApp({ render: () => h(RouterView) });
  app.use(router);
  app.mount(document.createElement('div'));
  await router.isReady();
  await nextTick();
});

afterEach(() => {
  app?.unmount();
  app = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function traverse(delta: number, path: string): Promise<void> {
  router.go(delta);
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(path));
  await nextTick();
}

describe('usePageScroll', () => {
  it('opens a page at its top and returns to where the previous one was left', async () => {
    top = 600;
    await router.push('/books/1');
    expect(top).toBe(0);

    top = 200;
    await traverse(-1, '/books');
    expect(top).toBe(600);

    await traverse(1, '/books/1');
    expect(top).toBe(200);
  });

  it('waits for a list that loads again', async () => {
    top = 600;
    await router.push('/books/1');
    maxTop = 0;
    await traverse(-1, '/books');
    expect(top).toBe(0);

    contentHeight(1000);
    expect(top).toBe(600);
    contentHeight(50);
    contentHeight(1000);
    expect(top).toBe(600);
  });

  it('keeps the place when leaving again before the list loaded', async () => {
    top = 600;
    await router.push('/books/1');
    maxTop = 0;
    await traverse(-1, '/books');
    await traverse(1, '/books/1');
    maxTop = 1000;
    await traverse(-1, '/books');
    expect(top).toBe(600);
  });

  it('leaves the page alone once the reader scrolls it', async () => {
    top = 600;
    await router.push('/books/1');
    maxTop = 300;
    await traverse(-1, '/books');

    window.dispatchEvent(new Event('touchstart'));
    top = 100;
    contentHeight(1000);
    expect(top).toBe(100);
  });

  it('stays put when only the query changes', async () => {
    top = 600;
    await router.push('/books?view=list');
    expect(top).toBe(600);
  });

  it('returns to the place after a page outside the layout', async () => {
    await router.push('/books/1');
    top = 200;
    await router.push('/reader');
    await nextTick();
    await traverse(-1, '/books/1');
    expect(top).toBe(200);
  });

  it('opens an already visited page at its top when it is not a return', async () => {
    top = 600;
    await router.push('/books/1');
    await router.push('/books');
    expect(top).toBe(0);
  });
});
