import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { exportMobileFile } from '@/providers/mobileBookExport';
import { openMobileFileExternally } from './externalOpen';
import { getActiveShelfEntry } from '@/providers/mobileConfig';
import { isServerUnreachableError } from '@/providers/serverUnreachableError';
import { getBookshelfProvider } from '@/providers';
import {
  createBrowserPlatform,
  type ExternalOpenResult,
  type PlatformCapabilities
} from '@/providers/platformCapabilities';
import type { DownloadedFile } from '@/types/source';

async function openSourceExternally(bookId: string, sourceId: string): Promise<ExternalOpenResult> {
  let file: DownloadedFile;
  try {
    file = await getBookshelfProvider().downloadSource(bookId, sourceId);
  } catch (err) {
    if (getActiveShelfEntry()?.type !== 'local' && isServerUnreachableError(err)) {
      return { code: 'NEEDS_CONNECTION' };
    }
    throw err;
  }
  return openMobileFileExternally(file);
}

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
      },
      async saveBookPackageToFile(bookId: string) {
        return exportMobileFile(await getBookshelfProvider().downloadBookPackage(bookId));
      },
      openSourceExternally,
      externalOpenUsesCopy: true,
      filePickerMatchesByMime: true
    } : {})
  };
}
