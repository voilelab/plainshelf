import { describe, expect, it } from 'vitest';
import {
  IMAGE_RESERVE_PX,
  estimateMarkdownBlockHeight,
  estimateTextBlockHeight
} from './estimateBlockHeight';
import type { ReaderMarkdownAsset } from '@/utils/renderMarkdownBlocks';

const standard = { lineHeight: 1.9, paragraphGapEm: 0.92 };

function asset(token: string): ReaderMarkdownAsset {
  return { kind: 'asset', token, name: 'x.png', alt: '', src: 'assets/x.png' } as unknown as ReaderMarkdownAsset;
}

describe('estimateMarkdownBlockHeight', () => {
  it('reserves real space for an asset-only block instead of one empty line', () => {
    const image = estimateMarkdownBlockHeight({
      type: 'html',
      html: '<span class="reader-asset-slot" title="t"></span>',
      images: [asset('t')]
    }, standard);
    const emptyish = estimateMarkdownBlockHeight({ type: 'html', html: '<p></p>', images: [] }, standard);
    expect(image).toBeGreaterThan(300);
    expect(image).toBeGreaterThan(emptyish * 3);
  });

  it('adds IMAGE_RESERVE_PX per image', () => {
    const html = '<p class="reader-text-block">caption</p>';
    const one = estimateMarkdownBlockHeight({ type: 'html', html, images: [asset('a')] }, standard);
    const two = estimateMarkdownBlockHeight({
      type: 'html',
      html,
      images: [asset('a'), asset('b')]
    }, standard);
    expect(two - one).toBe(IMAGE_RESERVE_PX);
  });

  it('reserves less for an external image than for an illustration', () => {
    const height = (image: ReaderMarkdownAsset) =>
      estimateMarkdownBlockHeight({ type: 'html', html: '', images: [image] }, standard);
    const external = height({ ...asset('a'), kind: 'external' });
    expect(external).toBeGreaterThan(estimateMarkdownBlockHeight({ type: 'html', html: '', images: [] }, standard));
    expect(external).toBeLessThan(height(asset('a')));
  });

  it('does not treat a long single code line as wrapped prose', () => {
    const longLine = 'a'.repeat(400);
    const code = estimateMarkdownBlockHeight({
      type: 'html',
      html: `<pre class="reader-md-code"><code>${longLine}\n</code></pre>`,
      images: []
    }, standard);
    const prose = estimateMarkdownBlockHeight({
      type: 'html',
      html: `<p class="reader-text-block">${longLine}</p>`,
      images: []
    }, standard);
    expect(code).toBeLessThan(prose);
  });
});

describe('estimateTextBlockHeight', () => {
  it('follows the line and paragraph spacing', () => {
    const block = { type: 'paragraph' as const, text: 'x'.repeat(2000) };
    const base = estimateTextBlockHeight(block, standard);
    expect(estimateTextBlockHeight(block, { ...standard, lineHeight: 2.2 })).toBeGreaterThan(base);
    expect(estimateTextBlockHeight(block, { ...standard, paragraphGapEm: 0 })).toBeLessThan(base);
  });
});
