// @vitest-environment jsdom
import { computed, createApp, h, nextTick, ref, type App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import ReaderBlockWindow from './ReaderBlockWindow.vue';

interface Item {
  label: string;
}

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  readonly elements = new Set<Element>();
  constructor(private readonly callback: IntersectionObserverCallback) {
    MockIntersectionObserver.instances.push(this);
  }
  observe(el: Element): void {
    this.elements.add(el);
  }
  unobserve(el: Element): void {
    this.elements.delete(el);
  }
  disconnect(): void {
    this.elements.clear();
  }
  emit(target: Element, isIntersecting: boolean): void {
    this.callback(
      [{ target, isIntersecting } as unknown as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
}

class MockResizeObserver {
  static instances: MockResizeObserver[] = [];
  readonly elements = new Set<Element>();
  constructor(private readonly callback: ResizeObserverCallback) {
    MockResizeObserver.instances.push(this);
  }
  observe(el: Element): void {
    this.elements.add(el);
  }
  unobserve(el: Element): void {
    this.elements.delete(el);
  }
  disconnect(): void {
    this.elements.clear();
  }
  emit(target: Element): void {
    this.callback(
      [{ target } as unknown as ResizeObserverEntry],
      this as unknown as ResizeObserver
    );
  }
}

interface WindowHandle {
  heights: readonly number[];
}

let app: App | null = null;
let handle: WindowHandle | null = null;
let host: HTMLElement | null = null;

const scale = ref(1);

function mount(items: Item[]): HTMLElement {
  const list = ref(items);
  host = document.createElement('div');
  document.body.append(host);
  app = createApp({
    setup: () => {
      const estimate = computed(() => {
        const factor = scale.value;
        return (item: unknown) => (100 + (item as Item).label.length) * factor;
      });
      return () => h(
        ReaderBlockWindow,
        {
          items: list.value,
          estimate: estimate.value,
          ref: (instance: unknown) => {
            handle = instance as WindowHandle | null;
          }
        },
        { default: ({ item }: { item: Item }) => h('div', { class: 'content' }, item.label) }
      );
    }
  });
  app.mount(host);
  return host;
}

function setOffsetHeight(el: HTMLElement, px: number): void {
  Object.defineProperty(el, 'offsetHeight', { configurable: true, value: px });
}

function wrappers(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('[data-window-index]'));
}

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
  handle = null;
  scale.value = 1;
  MockIntersectionObserver.instances.length = 0;
  MockResizeObserver.instances.length = 0;
  delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver;
  delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
});

describe('ReaderBlockWindow', () => {
  it('mounts every block when IntersectionObserver is unavailable', () => {
    const root = mount([{ label: 'A' }, { label: 'B' }, { label: 'C' }]);
    const contents = root.querySelectorAll('.content');
    expect(Array.from(contents, (el) => el.textContent)).toEqual(['A', 'B', 'C']);
    expect(wrappers(root).every((el) => el.style.minHeight === '')).toBe(true);
  });

  it('renders only the first block eagerly and holds the rest as placeholders', () => {
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver =
      MockIntersectionObserver;
    const root = mount([{ label: 'A' }, { label: 'B' }, { label: 'C' }]);

    const contents = root.querySelectorAll('.content');
    expect(Array.from(contents, (el) => el.textContent)).toEqual(['A']);
    const [, second, third] = wrappers(root);
    expect(second.style.minHeight).toBe('101px');
    expect(third.style.minHeight).toBe('101px');
  });

  it('mounts a block once the observer reports it near the viewport', async () => {
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver =
      MockIntersectionObserver;
    const root = mount([{ label: 'A' }, { label: 'B' }, { label: 'C' }]);
    const observer = MockIntersectionObserver.instances[0];
    const [, second] = wrappers(root);

    observer.emit(second, true);
    await nextTick();

    expect(second.querySelector('.content')?.textContent).toBe('B');
    expect(second.style.minHeight).toBe('');

    const content = second.querySelector<HTMLElement>('.content')!;
    content.innerHTML = '<h2 style="margin: 18px 0 10px">B</h2><p style="margin: 0 0 18.4px">text</p>';
    setOffsetHeight(second, 90);
    observer.emit(second, false);
    await nextTick();

    expect(second.querySelector('.content')).toBeNull();
    expect(second.style.minHeight).toBe('90px');
    expect(second.style.marginTop, 'keeps the margin that collapsed through the block').toBe('18px');
    expect(second.style.marginBottom).toBe('18.4px');
  });

  it('re-measures an active block when its content resizes', async () => {
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver =
      MockIntersectionObserver;
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = MockResizeObserver;
    const root = mount([{ label: 'A' }, { label: 'B' }, { label: 'C' }]);
    const intersections = MockIntersectionObserver.instances[0];
    const resizes = MockResizeObserver.instances[0];
    const [, second] = wrappers(root);

    setOffsetHeight(second, 320);
    intersections.emit(second, true);
    await nextTick();
    await nextTick();
    expect(handle?.heights[1]).toBe(320);

    setOffsetHeight(second, 540);
    resizes.emit(second);
    expect(handle?.heights[1], 'grown after the image loaded').toBe(540);

    setOffsetHeight(second, 40);
    resizes.emit(second);
    expect(handle?.heights[1], 'shrunk to the alt-text fallback').toBe(40);
  });

  it('ignores resizes of a block outside the window', () => {
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver =
      MockIntersectionObserver;
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = MockResizeObserver;
    const root = mount([{ label: 'A' }, { label: 'B' }, { label: 'C' }]);
    const [, , third] = wrappers(root);

    setOffsetHeight(third, 999);
    MockResizeObserver.instances[0].emit(third);

    expect(handle?.heights[2]).toBe(101);
  });

  it('rescales placeholders when the estimate changes', async () => {
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver =
      MockIntersectionObserver;
    const root = mount([{ label: 'A' }, { label: 'B' }, { label: 'C' }]);
    const observer = MockIntersectionObserver.instances[0];
    const [, second, third] = wrappers(root);
    setOffsetHeight(second, 300);
    observer.emit(second, true);
    await nextTick();
    observer.emit(second, false);
    await nextTick();

    scale.value = 2;
    await nextTick();
    await nextTick();

    expect(second.style.minHeight, 'keeps its measured proportion').toBe('600px');
    expect(third.style.minHeight).toBe('202px');
  });
});
