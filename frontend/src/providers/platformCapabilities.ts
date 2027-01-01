import type {
  DesktopAddShelfParams, DesktopModifyShelfParams, DesktopShelfDetails,
  DesktopShelfIDPreview, DesktopShelfSourceParams, DesktopQRShelf, DesktopQRResult,
  DesktopReconnectShelfParams, DesktopReconnectShelfResult
} from '@/api/desktop';
import type { ShelfSourceCheck } from '@/utils/shelfSourceCheck';
import { getShell } from '@/platform/shell';
import { isWailsRuntime } from '@/platform/runtime';
import { createWailsPlatform } from './wailsBookshelfProvider';

export interface DesktopImportBookResult {
  path?: string;
  id?: string;
  format?: string;
  error?: string;
  code?: string;
  params?: Record<string, string>;
}

export interface ExternalOpenResult {
  code?: string;
  read_only_copy?: boolean;
}

export interface PlatformCapabilities {
  shelves?: {
    browserStorage?: boolean;
    previewLANShareQR?(text: string): Promise<DesktopQRShelf[]>;
    importLANShareQR?(text: string): Promise<DesktopQRResult[]>;
    previewShelfID(name: string): Promise<DesktopShelfIDPreview>;
    addShelf(params: DesktopAddShelfParams): Promise<void>;
    checkShelfSource(params: DesktopShelfSourceParams): Promise<ShelfSourceCheck>;
    listShelfDetails?(): Promise<DesktopShelfDetails[]>;
    retryShelf?(id: string): Promise<void>;
    reconnectShelf?(params: DesktopReconnectShelfParams): Promise<DesktopReconnectShelfResult>;
    getShelfDetails(id: string): Promise<DesktopShelfDetails>;
    modifyShelf(params: DesktopModifyShelfParams): Promise<void>;
    removeShelf(id: string): Promise<void>;
  };
  openLocalBookFiles?(): Promise<string[] | null>;
  importBookFromLocalPath?(
    path: string,
    folder: string,
    epubStrategy?: string
  ): Promise<DesktopImportBookResult | null>;
  notifyImportFinished?(title: string, body: string): Promise<void>;
  openFolder?(path: string): Promise<void>;
  openBookFolder?(id: string): Promise<void>;
  openShelfFolder?(id: string): Promise<void>;
  chooseShelfDirectory?(): Promise<string | null>;
  saveSourceToFile?(bookId: string, sourceId: string): Promise<string | void>;
  saveBookPackageToFile?(bookId: string): Promise<string | void>;
  openSourceExternally?(bookId: string, sourceId: string): Promise<ExternalOpenResult>;
  externalOpenUsesCopy?: boolean;
  downloadsByLink?: boolean;
  viewsEpubOriginals?: boolean;
  offersNewReader?: boolean;
  editsIgnoredDirs?: boolean;
  setsShelfBackdrop?: boolean;
  readingNeedsDownload?: boolean;
  openReader?(id: string, section?: number): Promise<void>;
  openExternalUrl?(url: string): Promise<void>;
  getFreeStorageBytes?(): Promise<number>;
  coversMustBeFetchedAsBlob?: boolean;
  filePickerMatchesByMime?: boolean;
}

declare global {
  interface Window {
    plainshelfDemoPlatform?: Pick<PlatformCapabilities, 'shelves' | 'chooseShelfDirectory'>;
  }
}

export function createBrowserPlatform(): PlatformCapabilities {
  return {
    downloadsByLink: true,
    viewsEpubOriginals: true,
    offersNewReader: true,
    editsIgnoredDirs: true,
    setsShelfBackdrop: true,
    async openExternalUrl(url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };
}

let desktop: PlatformCapabilities | undefined;
const browser = createBrowserPlatform();
const wasmDemo = new WeakMap<object, PlatformCapabilities>();

function wasmDemoPlatform(): PlatformCapabilities | undefined {
  const host = typeof window === 'undefined' ? undefined : window.plainshelfDemoPlatform;
  if (!host) return undefined;
  let platform = wasmDemo.get(host);
  if (!platform) {
    platform = { ...browser, downloadsByLink: false, viewsEpubOriginals: false, ...host };
    wasmDemo.set(host, platform);
  }
  return platform;
}

export function getPlatformCapabilities(): PlatformCapabilities {
  const fromShell = getShell()?.platform;
  if (fromShell) return fromShell;
  if (isWailsRuntime()) {
    desktop ??= createWailsPlatform();
    return desktop;
  }
  return wasmDemoPlatform() ?? browser;
}
