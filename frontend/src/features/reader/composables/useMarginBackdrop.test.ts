// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getPreference, setPreference } from '@/storage/preferences';
import type { ShelfBackdrop } from '@/storage/shelfBackdrops';

const shelf = vi.hoisted(() => ({ current: { value: null as (ShelfBackdrop & { url?: string }) | null } }));

vi.mock('@/composables/useShelfBackdrop', async () => {
  const { ref } = await import('vue');
  shelf.current = ref(null) as typeof shelf.current;
  return { useShelfBackdrop: () => ({ current: shelf.current }) };
});

import { useMarginBackdrop } from './useMarginBackdrop';

const KEY = 'reader-margin-backdrop';
const display = { placement: 'sidebar', strength: 10 } as const;

beforeEach(() => {
  setPreference(KEY, null);
  shelf.current.value = null;
});

describe('useMarginBackdrop', () => {
  it('keeps the choice on the device but shows nothing for a shelf without a background', () => {
    const { available, enabled, marginStyle, setEnabled } = useMarginBackdrop();
    setEnabled(true);

    expect(getPreference(KEY)).toBe('true');
    expect([available.value, enabled.value, marginStyle.value]).toEqual([false, false, {}]);

    shelf.current.value = { kind: 'color', swatch: 'sage', ...display };
    expect(enabled.value).toBe(true);
  });
});
