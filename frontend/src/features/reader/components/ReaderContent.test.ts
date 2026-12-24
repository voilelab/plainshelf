// @vitest-environment jsdom
import { createApp, h, nextTick, type App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { useReaderTypography } from '@/features/reader/composables/useReaderTypography';
import ReaderContent from './ReaderContent.vue';

let app: App | null = null;

function mount(text: string): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  app = createApp({
    setup: () => () =>
      h(ReaderContent, {
        bookId: 'book-1',
        sourceId: 'source-1',
        bookFormat: 'txt',
        section: { index: 0, title: '', startOffset: 0, endOffset: text.length, text }
      })
  });
  app.mount(host);
  return host;
}

afterEach(() => {
  app?.unmount();
  app = null;
  document.body.innerHTML = '';
  useReaderTypography().resetTypography();
});

describe('ReaderContent', () => {
  it('splits text into lines only while first-line indent is on, and never in quotes', async () => {
    const host = mount('甲。\n乙。\n\n> 引用。\n> 續。');
    const [paragraph, quote] = host.querySelectorAll('.reader-text-block');
    expect(paragraph.innerHTML.replace(/<!--.*?-->/g, '')).toBe('甲。\n乙。');

    useReaderTypography().setTypography('firstLineIndent', 'two-characters');
    await nextTick();

    const lines = [...paragraph.querySelectorAll('.reader-text-line--indented')];
    expect(lines.map((line) => line.textContent)).toEqual(['甲。', '乙。']);
    expect(paragraph.textContent).toBe('甲。乙。');
    expect(quote.querySelector('.reader-text-line')).toBeNull();
    expect(quote.textContent).toBe('引用。\n續。');
  });
});
