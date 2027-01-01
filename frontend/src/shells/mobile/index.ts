import { Capacitor } from '@capacitor/core';
import { listServerShelves } from '@/api/shelves';
import { createMobilePlatform } from './platform';
import { setApiTransport } from '@/api/client';
import { FilesystemMobileBookCache } from '@/providers/mobile/filesystemMobileBookCache';
import { FilesystemMobileCoverCache } from '@/providers/mobile/filesystemMobileCoverCache';
import {
  EmbeddedPCloudReader,
  EMBEDDED_PCLOUD_SHELF_ID,
  embeddedPCloudFetch,
  openEmbeddedPCloudShelf
} from '@/providers/mobile/embeddedPCloud';
import { localShelfFetch } from '@/providers/mobile/localShelf';
import { removeStaleOpenedCopies } from './externalOpen';
import { MobileBookshelfProvider } from '@/providers/mobile/mobileBookshelfProvider';
import {
  getActiveShelfEntry,
  getActiveShelfEntryToken,
  initMobileConfig,
  isShelfEntryConfigured,
  type DavShelfEntry,
  type PCloudShelfEntry,
  type ShelfEntry
} from '@/providers/mobile/mobileConfig';
import { shelfSourceNeedsSecret } from '@/utils/shelfSourceCheck';
import { settleMovedReadingData } from '@/providers/mobile/movedReadingData';
import { settleProgressFiles } from '@/providers/mobile/progressFiles';
import { registerShell } from '@/platform/shell';
import { installBackButton } from './backButton';
import { installSystemBars } from './systemBars';
import { createMobileDeviceDocumentStorage } from './deviceDocumentStorage';
import { activeMobileShelfInfo } from './shelfInfo';
import { adoptLocalShelves } from './adoptLocalShelves';
import { mobileShelfReconnectTo, mobileShelfUnavailable } from './shelfUnavailable';
import { installMobileRouterGuards } from './routerGuard';
import { createMobileShelfPicker } from './shelfPicker';
import { ServerBookshelfProvider } from '@/providers/serverBookshelfProvider';

function isUsableEmbeddedEntry(entry: ShelfEntry | null): entry is PCloudShelfEntry | DavShelfEntry {
  if (!entry || !isShelfEntryConfigured(entry)) {
    return false;
  }
  if (entry.type === 'dav') {
    return !shelfSourceNeedsSecret(entry.davSource, entry.davUsername) || Boolean(getActiveShelfEntryToken());
  }
  return entry.type === 'pcloud' && Boolean(getActiveShelfEntryToken());
}

export async function installMobileShell(): Promise<void> {
  await initMobileConfig();
  await adoptLocalShelves();
  if (Capacitor.isNativePlatform()) {
    void removeStaleOpenedCopies();
    installSystemBars();
  }
  const active = getActiveShelfEntry();
  const isLocal = active?.type === 'local';
  const wrapsRemote = !isLocal && !isUsableEmbeddedEntry(active);
  if (isLocal) {
    setApiTransport({ fetch: localShelfFetch, allowMobileWrites: true });
  }
  if (isUsableEmbeddedEntry(active)) {
    void openEmbeddedPCloudShelf(active);
    setApiTransport({ fetch: embeddedPCloudFetch, allowMobileWrites: false });
  }

  registerShell({
    platform: createMobilePlatform(),
    activeShelfInfo: activeMobileShelfInfo,
    shelfUnavailable: mobileShelfUnavailable,
    shelfReconnectTo: mobileShelfReconnectTo,
    async loadActiveShelfInfo(shelf) {
      try {
        const listed = await listServerShelves();
        const engineID = isUsableEmbeddedEntry(active) ? EMBEDDED_PCLOUD_SHELF_ID : shelf.id;
        const engine = listed.find((item) => item.id === engineID);
        return {
          ...shelf, ...engine, id: shelf.id, name: shelf.name,
          capabilities: { ...engine?.capabilities, ...(wrapsRemote ? { download: true } : {}) },
          offline: engine?.offline
        };
      } catch {
        return { ...shelf, capabilities: { download: wrapsRemote } };
      }
    },
    createShelfPicker: createMobileShelfPicker,
    installRouterGuards: installMobileRouterGuards,
    createDeviceDocumentStorage: createMobileDeviceDocumentStorage,

    createProvider: () => {
      if (isLocal) {
        return new ServerBookshelfProvider();
      }
      if (isUsableEmbeddedEntry(getActiveShelfEntry())) {
        return new EmbeddedPCloudReader();
      }
      // Capacitor Filesystem 8.1.3 Directory.Data uses native app-private files, separate from WebView origin storage.
      return new MobileBookshelfProvider(
        new ServerBookshelfProvider(),
        new FilesystemMobileBookCache(),
        undefined,
        new FilesystemMobileCoverCache()
      );
    }
  });
  await installBackButton();
  await settleProgressFiles();
  await settleMovedReadingData();
}
