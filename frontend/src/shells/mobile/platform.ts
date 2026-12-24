import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { exportMobileFile } from '@/providers/mobileBookExport';
import { getBookshelfProvider } from '@/providers';
import { createBrowserPlatform, type PlatformCapabilities } from '@/providers/platformCapabilities';

export function createMobilePlatform(): PlatformCapabilities {
  return {
    coversMustBeFetchedAsBlob: true,
    openExternalUrl: Capacitor.isNativePlatform()
      ? async (url) => { await Browser.open({ url }); }
      : createBrowserPlatform().openExternalUrl,
    async getStorageEstimate() {
      if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return { supported: false };
      try {
        const { usage, quota } = await navigator.storage.estimate();
        return { supported: true, usage, quota };
      } catch {
        return { supported: false };
      }
    },
    ...(Capacitor.isNativePlatform() ? {
      async saveSourceToFile(bookId: string, sourceId: string) {
        return exportMobileFile(await getBookshelfProvider().downloadSource(bookId, sourceId));
      }
    } : {})
  };
}
