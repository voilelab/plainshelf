const PAGE_TURN_ANIMATION_ID = 'reader-page-turn';
const PAGE_TURN_DURATION_MS = 240;
const PAGE_TURN_OFFSET_PERCENT = 32;

export type PageTurnEntry = 'from-left' | 'from-right';

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function playPageTurn(element: Element | null, entry: PageTurnEntry): Animation | null {
  if (!element || typeof element.animate !== 'function' || prefersReducedMotion()) return null;

  for (const running of element.getAnimations?.() ?? []) {
    if (running.id === PAGE_TURN_ANIMATION_ID) running.cancel();
  }

  const offset = entry === 'from-right' ? PAGE_TURN_OFFSET_PERCENT : -PAGE_TURN_OFFSET_PERCENT;
  const animation = element.animate(
    [
      { transform: `translateX(${offset}%)`, opacity: 0 },
      { transform: 'translateX(0)', opacity: 1 }
    ],
    { duration: PAGE_TURN_DURATION_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
  );
  animation.id = PAGE_TURN_ANIMATION_ID;
  return animation;
}
