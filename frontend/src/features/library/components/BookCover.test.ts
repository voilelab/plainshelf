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

function tray(host: HTMLElement): HTMLElement | null {
  return host.querySelector<HTMLElement>('.cover-action-tray');
}

function toggle(host: HTMLElement): HTMLButtonElement {
  const button = host.querySelector<HTMLButtonElement>('.cover-options-toggle');
  if (!button) throw new Error('the cover-options toggle is missing');
  return button;
}

describe('BookCover options tray', () => {
  it('keeps the action buttons mounted while the tray is collapsed', () => {
    const host = mount();

    const collapsed = tray(host);
    expect(collapsed).not.toBeNull();
    expect(collapsed!.hasAttribute('hidden')).toBe(true);
    expect(collapsed!.querySelectorAll('.cover-btn')).toHaveLength(3);
  });

  it('reveals the same tray when the toggle is opened', async () => {
    const host = mount();

    toggle(host).click();
    await new Promise((resolve) => setTimeout(resolve));
    await nextTick();

    const opened = tray(host);
    expect(opened!.hasAttribute('hidden')).toBe(false);
    expect(opened!.querySelectorAll('.cover-btn')).toHaveLength(3);
    expect(toggle(host).getAttribute('aria-expanded')).toBe('true');
  });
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

  it('is disabled when the source has no pages', () => {
    const host = mount({ pageSourceId: 'pages', pages: [] });
    const buttons = host.querySelectorAll<HTMLButtonElement>('.cover-btn');
    expect(buttons[3].disabled).toBe(true);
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

  it('shows why a PDF could not be used', async () => {
    setCoverFromPdfSource.mockRejectedValue(new Error('password-protected'));
    const { host, onCoverChanged } = await clickFirstPage();
    expect(host.querySelector('.cover-status.error')?.textContent).toContain('password-protected');
    expect(onCoverChanged).not.toHaveBeenCalled();
  });
});
