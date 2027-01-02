// @vitest-environment jsdom
import { createApp, h, nextTick, reactive, type App } from 'vue';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ChapterModal from './ChapterModal.vue';

const ITEM_HEIGHT = 60;
const BODY_HEIGHT = 300;
const sections = Array.from({ length: 24 }, (_, index) => ({ index, title: `Chapter ${index + 1}` }));
const isItem = (element: HTMLElement) => element.classList.contains('chapter-modal-item');

let app: App | undefined;

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return isItem(this) ? [...this.parentElement!.children].indexOf(this) * ITEM_HEIGHT : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return isItem(this) ? ITEM_HEIGHT : 0;
  });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(BODY_HEIGHT);
});

afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('centres the current chapter on each open and leaves later scrolling alone', async () => {
  const props = reactive({ open: false, sections, currentSectionIndex: 20, theme: 'light' as const });
  app = createApp({ render: () => h(ChapterModal, props) });
  app.mount(document.body.appendChild(document.createElement('div')));
  const body = () => document.querySelector<HTMLElement>('[data-dialog-body]')!;
  const centred = (index: number) => index * ITEM_HEIGHT - (BODY_HEIGHT - ITEM_HEIGHT) / 2;
  async function setOpen(open: boolean): Promise<void> {
    props.open = open;
    await vi.waitFor(() => expect(body() !== null).toBe(open));
  }

  await setOpen(true);
  expect(document.querySelector('.chapter-modal-item.active')?.textContent).toContain('Chapter 21');
  expect(body().scrollTop).toBe(centred(20));

  body().scrollTop = 5;
  props.currentSectionIndex = 10;
  await nextTick();
  expect(body().scrollTop).toBe(5);

  await setOpen(false);
  await setOpen(true);
  expect(body().scrollTop).toBe(centred(10));
});
