import type { ShelfSourceKind } from '@/utils/shelfSourceCheck';

export interface ReconnectableShelf {
  id: string;
  name: string;
  source: ShelfSourceKind;
  url: string;
  username?: string;
}

export function isReconnectable(shelf: {
  id: string;
  name: string;
  source: ShelfSourceKind | '';
  url: string;
}): shelf is ReconnectableShelf {
  return shelf.source !== '';
}
