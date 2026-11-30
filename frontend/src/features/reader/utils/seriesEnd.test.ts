// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { revealSeriesEnd } from './seriesEnd';

function container(cardBottom: number | null): { root: HTMLElement; card: HTMLElement | null } {
  const root = document.createElement('div');
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({ bottom: 800 } as DOMRect);
  if (cardBottom === null) return { root, card: null };
  const card = document.createElement('section');
  card.dataset.seriesEnd = '';
  card.scrollIntoView = vi.fn();
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ bottom: cardBottom } as DOMRect);
  root.append(card);
  return { root, card };
}

describe('revealSeriesEnd', () => {
  it('scrolls a card below the fold into view', () => {
    const { root, card } = container(1200);
    expect(revealSeriesEnd(root)).toBe(true);
    expect(card!.scrollIntoView).toHaveBeenCalledOnce();
  });

  it('declines when the card is already in view or absent', () => {
    const { root, card } = container(790);
    expect(revealSeriesEnd(root)).toBe(false);
    expect(card!.scrollIntoView).not.toHaveBeenCalled();
    expect(revealSeriesEnd(container(null).root)).toBe(false);
    expect(revealSeriesEnd(null)).toBe(false);
  });
});
