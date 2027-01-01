import type { RouteLocationRaw } from 'vue-router';
import type { ShelfUnavailable } from '@/platform/shell';
import {
  getActiveShelfEntry,
  isActiveShelfEntryUsable,
  isPairableEntry,
  isShelfEntryConfigured,
  type ShelfEntry
} from '@/providers/mobile/mobileConfig';

export const MANAGE_SHELVES_ROUTE = { path: '/settings', query: { tab: 'shelves' } };

function credentialRoute(entry: ShelfEntry): RouteLocationRaw {
  const name = isPairableEntry(entry) && isShelfEntryConfigured(entry) ? 'mobile-shelf-reconnect' : 'mobile-shelf-edit';
  return { name, params: { entryId: entry.id } };
}

export function mobileShelfReconnectTo(): RouteLocationRaw | null {
  const entry = getActiveShelfEntry();
  return entry?.type === 'dav' ? credentialRoute(entry) : null;
}

export function mobileShelfUnavailable(): ShelfUnavailable | null {
  const entry = getActiveShelfEntry();
  if (!entry) {
    return {
      messageKey: 'layout.shelf.unavailableDescription',
      actionKey: 'layout.shelf.manage',
      fixTo: MANAGE_SHELVES_ROUTE
    };
  }
  if (isActiveShelfEntryUsable()) {
    return null;
  }
  return {
    messageKey: 'layout.shelf.unusableDescription',
    actionKey: 'layout.shelf.fix',
    fixTo: credentialRoute(entry)
  };
}
