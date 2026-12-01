/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { playPageTurn } from './pageTurn';

function fakeElement(running: Animation[] = []) {
  const animation = { id: '', cancel: vi.fn() } as unknown as Animation;
  const element = document.createElement('div');
  const animate = vi.fn<(keyframes: Keyframe[]) => Animation>(() => animation);
  Object.assign(element, { animate, getAnimations: () => running });
  return { element, animate, animation };
}

function stubReducedMotion(matches: boolean): void {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches })));
}

describe('playPageTurn', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('slides content in from the side it enters', () => {
    stubReducedMotion(false);
    const { element, animate, animation } = fakeElement();

    expect(playPageTurn(element, 'from-right')).toBe(animation);
    expect(animate.mock.calls[0][0]).toEqual([
      { transform: 'translateX(32%)', opacity: 0 },
      { transform: 'translateX(0)', opacity: 1 }
    ]);

    playPageTurn(element, 'from-left');
    expect(animate.mock.calls[1][0]).toEqual([
      { transform: 'translateX(-32%)', opacity: 0 },
      { transform: 'translateX(0)', opacity: 1 }
    ]);
  });

  it('cancels a page turn still running but not other animations', () => {
    stubReducedMotion(false);
    const turn = { id: 'reader-page-turn', cancel: vi.fn() } as unknown as Animation;
    const other = { id: 'other', cancel: vi.fn() } as unknown as Animation;
    const { element } = fakeElement([turn, other]);

    playPageTurn(element, 'from-right');

    expect(turn.cancel).toHaveBeenCalledOnce();
    expect(other.cancel).not.toHaveBeenCalled();
  });

  it('skips the animation when the system asks for reduced motion', () => {
    stubReducedMotion(true);
    const { element, animate } = fakeElement();

    expect(playPageTurn(element, 'from-right')).toBeNull();
    expect(animate).not.toHaveBeenCalled();
  });

  it('skips the animation where the Web Animations API is missing', () => {
    stubReducedMotion(false);

    expect(playPageTurn(document.createElement('div'), 'from-right')).toBeNull();
    expect(playPageTurn(null, 'from-right')).toBeNull();
  });
});
