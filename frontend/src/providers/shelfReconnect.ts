import type { RouteLocationRaw } from 'vue-router';
import type { ShelfInfo } from '@/api/shelves';
import { getPlatformCapabilities } from './platformCapabilities';
import { getShell } from '@/platform/shell';

export function shelfReconnectTo(shelf: ShelfInfo | undefined): RouteLocationRaw | null {
  const shell = getShell();
  if (shell) {
    return shell.shelfReconnectTo?.() ?? null;
  }
  return shelf?.kind === 'virtual' && getPlatformCapabilities().shelves?.reconnectShelf
    ? { path: '/settings', query: { tab: 'shelves', reconnect: shelf.id } }
    : null;
}
