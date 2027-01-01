import type { ShareComparison } from '@/providers/mobile/localShelf';
import { isPairableEntry, type DavShelfEntry, type ShelfEntry } from '@/providers/mobile/mobileConfig';

interface SharedShelf {
  id: string;
  name: string;
  url: string;
}

export interface SharedShelfPlan {
  shelf: SharedShelf;
  existing: DavShelfEntry[];
}

type ReconnectMatch = { kind: 'sameAddress' | 'notShared' } | { kind: 'moved'; shelf: SharedShelf };

export type MoveVerdict = 'sameShare' | 'overlap' | 'different' | 'noSavedBooks' | 'emptyShelf';

function withoutTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function planLanShareImport(shelves: SharedShelf[], entries: ShelfEntry[]): SharedShelfPlan[] {
  const pairable = entries.filter(isPairableEntry);
  return shelves.map((shelf) => ({
    shelf,
    existing: pairable.filter((entry) => withoutTrailingSlash(entry.davUrl) === withoutTrailingSlash(shelf.url))
  }));
}

export function matchReconnect(target: DavShelfEntry, plans: SharedShelfPlan[]): ReconnectMatch {
  if (plans.some((plan) => plan.existing.some((entry) => entry.id === target.id))) {
    return { kind: 'sameAddress' };
  }
  const id = sharedShelfID(target.davUrl);
  const moved = plans.find((plan) => plan.shelf.id === id);
  return moved ? { kind: 'moved', shelf: moved.shelf } : { kind: 'notShared' };
}

const SAME_SHELF_RATIO = 0.5;

export function judgeMove({ books, saved, shared }: Omit<ShareComparison, 'code'>): MoveVerdict {
  if (saved === 0) return 'noSavedBooks';
  if (books === 0) return 'emptyShelf';
  return shared / saved >= SAME_SHELF_RATIO ? 'overlap' : 'different';
}

function sharedShelfID(davUrl: string): string {
  const segment = withoutTrailingSlash(davUrl).split('/').pop() ?? '';
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function pairAddressOf(davUrl: string): string {
  try {
    const url = new URL(davUrl);
    return url.protocol === 'http:' ? url.host : '';
  } catch {
    return '';
  }
}
