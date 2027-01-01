// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { setCoverFromPdfSource } = vi.hoisted(() => ({ setCoverFromPdfSource: vi.fn() }));
vi.mock('@/composables/setCoverFromPdf', () => ({ setCoverFromPdfSource }));

vi.mock('@/providers', () => ({
  bookshelfWriter: () => ({ uploadBookCover: vi.fn(), deleteBookCover: vi.fn() })
}));

vi.mock('@/components/BookCoverImg.vue', () => ({
  default: defineComponent({ name: 'BookCoverImgStub', setup: () => () => h('img') })
}));

vi.mock('./GenerateCoverModal.vue', () => ({
  default: defineComponent({ name: 'GenerateCoverModalStub', setup: () => () => null })
}));

vi.mock('./PickPageCoverModal.vue', () => ({
  default: defineComponent({ name: 'PickPageCoverModalStub', setup: () => () => null })
}));

vi.mock('@/components/ConfirmModal.vue', () => ({
  default: defineComponent({ name: 'ConfirmModalStub', setup: () => () => null })
}));

import BookCover from './BookCover.vue';

const mounted: { app: App; host: HTMLElement }[] = [];

function mount(extra: Record<string, unknown> = {}): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp({
    setup: () => () => h(BookCover, { bookId: 'book-1', title: '書名', authors: [], ...extra })
  });
  app.mount(host);
  mounted.push({ app, host });
  return host;
}

afterEach(() => {
  for (const entry of mounted.splice(0)) {
    entry.app.unmount();
    entry.host.remove();
  }
});

describe('BookCover page picker button', () => {
  it('is offered only for an images source', () => {
    const plain = mount();
    expect(plain.querySelectorAll('.cover-btn')).toHaveLength(3);

    const comic = mount({ pageSourceId: 'pages', pages: [{ name: 'p-1.png', missing: false }] });
    const buttons = comic.querySelectorAll<HTMLButtonElement>('.cover-btn');
    expect(buttons).toHaveLength(4);
    expect(buttons[3].disabled).toBe(false);
  });
});

describe('BookCover first PDF page button', () => {
  async function clickFirstPage(onCoverChanged = vi.fn()) {
    const host = mount({ pdfSourceId: 'original', onCoverChanged });
    const button = [...host.querySelectorAll<HTMLButtonElement>('.cover-btn')]
      .find((candidate) => candidate.textContent?.trim() === 'Use first page')!;
    button.click();
    await nextTick();
    expect(button.disabled).toBe(true);
    await new Promise((resolve) => setTimeout(resolve));
    expect(button.disabled).toBe(false);
    return { host, onCoverChanged };
  }

  it('sets the cover from the PDF source', async () => {
    setCoverFromPdfSource.mockResolvedValue(undefined);
    const { host, onCoverChanged } = await clickFirstPage();
    expect(setCoverFromPdfSource).toHaveBeenCalledWith('book-1', 'original');
    expect(onCoverChanged).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.cover-status.error')).toBeNull();
  });
});
