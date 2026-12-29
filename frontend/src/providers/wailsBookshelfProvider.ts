import {
  openDesktopExternalURL,
  hasDesktopShelfManagementBindings,
  listDesktopShelfDetails,
  reconnectDesktopShelf,
  retryDesktopShelf,
  previewDesktopLANShareQR,
  importDesktopLANShareQR,
  addDesktopShelf,
  checkDesktopShelfSource,
  getDesktopShelfDetails,
  importDesktopBookFromLocalPath,
  modifyDesktopShelf,
  notifyDesktopImportFinished,
  openDesktopBookFiles,
  openDesktopBookFolder,
  openDesktopFolder,
  openDesktopReader,
  openDesktopShelfDirectory,
  openDesktopShelfFolder,
  openDesktopSourceExternally,
  previewDesktopShelfID,
  removeDesktopShelf,
  saveDesktopBookPackage,
  saveDesktopSource
} from '@/api/desktop';
import type {
  DesktopAddShelfParams,
  DesktopModifyShelfParams,
  DesktopShelfDetails,
  DesktopShelfIDPreview,
  DesktopShelfSourceParams
} from '@/api/desktop';
import { getActiveShelfID } from '@/api/client';
import { ServerBookshelfProvider } from './serverBookshelfProvider';
import type { DesktopImportBookResult } from './platformCapabilities';
import type { PlatformCapabilities } from './platformCapabilities';
import type { ShelfSourceCheck } from '@/utils/shelfSourceCheck';

export class WailsBookshelfProvider extends ServerBookshelfProvider {}

class WailsPlatform {
  openLocalBookFiles(): Promise<string[] | null> {
    return openDesktopBookFiles();
  }

  importBookFromLocalPath(
    localPath: string,
    folderPath: string,
    epubStrategy?: string
  ): Promise<DesktopImportBookResult | null> {
    return importDesktopBookFromLocalPath(localPath, folderPath, epubStrategy);
  }

  openDesktopFolder(folderPath: string): Promise<void> {
    return openDesktopFolder(folderPath);
  }

  openDesktopBookFolder(bookId: string): Promise<void> {
    return openDesktopBookFolder(bookId);
  }

  openDesktopReader(bookId: string, section?: number): Promise<void> {
    return openDesktopReader(bookId, section);
  }

  openDesktopShelfDirectory(): Promise<string | null> {
    return openDesktopShelfDirectory();
  }

  openDesktopShelfFolder(shelfID: string): Promise<void> {
    return openDesktopShelfFolder(shelfID);
  }

  previewDesktopShelfID(name: string): Promise<DesktopShelfIDPreview> {
    return previewDesktopShelfID(name);
  }

  addDesktopShelf(params: DesktopAddShelfParams): Promise<void> {
    return addDesktopShelf(params);
  }

  checkDesktopShelfSource(params: DesktopShelfSourceParams): Promise<ShelfSourceCheck> {
    return checkDesktopShelfSource(params);
  }

  removeDesktopShelf(shelfID: string): Promise<void> {
    return removeDesktopShelf(shelfID);
  }

  getDesktopShelfDetails(shelfID: string): Promise<DesktopShelfDetails> {
    return getDesktopShelfDetails(shelfID);
  }

  modifyDesktopShelf(params: DesktopModifyShelfParams): Promise<void> {
    return modifyDesktopShelf(params);
  }

  saveSourceToFile(bookId: string, sourceId: string): Promise<void> {
    return saveDesktopSource(getActiveShelfID(), bookId, sourceId);
  }
}

export function createWailsPlatform(): PlatformCapabilities {
  const host = new WailsPlatform();
  return {
    shelves: {
      ...(hasDesktopShelfManagementBindings()
        ? {
            listShelfDetails: listDesktopShelfDetails,
            retryShelf: retryDesktopShelf,
            reconnectShelf: reconnectDesktopShelf
          }
        : {}),
      previewLANShareQR: previewDesktopLANShareQR,
      importLANShareQR: importDesktopLANShareQR,
      previewShelfID: host.previewDesktopShelfID.bind(host),
      addShelf: host.addDesktopShelf.bind(host),
      checkShelfSource: host.checkDesktopShelfSource.bind(host),
      getShelfDetails: host.getDesktopShelfDetails.bind(host),
      modifyShelf: host.modifyDesktopShelf.bind(host),
      removeShelf: host.removeDesktopShelf.bind(host)
    },
    openLocalBookFiles: host.openLocalBookFiles.bind(host),
    importBookFromLocalPath: host.importBookFromLocalPath.bind(host),
    notifyImportFinished: notifyDesktopImportFinished,
    openFolder: host.openDesktopFolder.bind(host),
    openBookFolder: host.openDesktopBookFolder.bind(host),
    openReader: host.openDesktopReader.bind(host),
    chooseShelfDirectory: host.openDesktopShelfDirectory.bind(host),
    openShelfFolder: host.openDesktopShelfFolder.bind(host),
    saveSourceToFile: host.saveSourceToFile.bind(host),
    saveBookPackageToFile: saveDesktopBookPackage,
    openSourceExternally: openDesktopSourceExternally,
    openExternalUrl: openDesktopExternalURL
  };
}
