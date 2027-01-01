type Side = 'top' | 'right' | 'bottom' | 'left';

function safeAreaInset(side: Side): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--safe-area-${side}`);
  return Number.parseFloat(value) || 0;
}

export function collisionPaddingWithGap(gap: number): Readonly<Record<Side, number>> {
  return {
    get top() {
      return gap + safeAreaInset('top');
    },
    get right() {
      return gap + safeAreaInset('right');
    },
    get bottom() {
      return gap + safeAreaInset('bottom');
    },
    get left() {
      return gap + safeAreaInset('left');
    }
  };
}

export const SAFE_AREA_PADDING = collisionPaddingWithGap(0);

// Reka UI 2.10.5 SelectPopperPosition defaults collisionPadding to 10, and passing one replaces that default.
export const SELECT_SAFE_AREA_PADDING = collisionPaddingWithGap(10);
