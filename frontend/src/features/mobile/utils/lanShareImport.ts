import { isPairableEntry, type DavShelfEntry, type ShelfEntry } from '@/providers/mobileConfig';

interface SharedShelf {
  id: string;
  name: string;
  url: string;
}

export interface SharedShelfPlan {
  shelf: SharedShelf;
  existing: DavShelfEntry[];
}

type ReconnectMismatch = 'moved' | 'notShared';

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

export function reconnectMismatch(target: DavShelfEntry, plans: SharedShelfPlan[]): ReconnectMismatch | null {
  if (plans.some((plan) => plan.existing.some((entry) => entry.id === target.id))) {
    return null;
  }
  const id = sharedShelfID(target.davUrl);
  return plans.some((plan) => plan.shelf.id === id) ? 'moved' : 'notShared';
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
