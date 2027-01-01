import { beforeEach, describe, expect, it } from 'vitest';

import { useToasts } from './useToasts';

function clearToasts(): void {
  const { toasts, dismissToast } = useToasts();
  for (const toast of [...toasts.value]) {
    dismissToast(toast.id);
  }
}

beforeEach(() => {
  clearToasts();
});

describe('useToasts', () => {
  it('keeps identical messages apart', () => {
    const { showToast, toasts } = useToasts();

    const first = showToast('Found 3183 books in 21 folders');
    const second = showToast('Found 3183 books in 21 folders');

    expect(first).not.toBe(second);
    expect(toasts.value).toHaveLength(2);
  });

  it('dismisses only the toast asked for', () => {
    const { showToast, dismissToast, toasts } = useToasts();
    const first = showToast('first');
    showToast('second');

    dismissToast(first);

    expect(toasts.value.map((toast) => toast.message)).toEqual(['second']);
    dismissToast(first);
    expect(toasts.value).toHaveLength(1);
  });
});
