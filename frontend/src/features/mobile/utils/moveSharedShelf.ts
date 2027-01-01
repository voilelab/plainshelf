import { openEmbeddedPCloudShelf } from '@/providers/mobile/embeddedPCloud';
import { LocalShelf } from '@/providers/mobile/localShelf';
import { getActiveShelfEntry, getShelfEntries, moveDavShelfEntries, type DavShelfEntry } from '@/providers/mobile/mobileConfig';
import { settleMovedReadingData } from '@/providers/mobile/movedReadingData';

async function offlineScope(entry: DavShelfEntry): Promise<string> {
  const { scope } = await LocalShelf.sourceShelfOfflineScope({
    source: entry.davSource,
    url: entry.davUrl,
    username: entry.davUsername ?? ''
  });
  return scope;
}

async function entriesSharingDownloads(target: DavShelfEntry): Promise<string[]> {
  const scope = await offlineScope(target);
  const ids: string[] = [];
  for (const entry of getShelfEntries()) {
    if (entry.type === 'dav' && entry.davUrl && (await offlineScope(entry)) === scope) {
      ids.push(entry.id);
    }
  }
  return ids;
}

export async function moveSharedShelf(target: DavShelfEntry, url: string, token: string): Promise<void> {
  const entryIds = await entriesSharingDownloads(target);
  try {
    await LocalShelf.moveShareOffline({ fromUrl: target.davUrl, toUrl: url, entryIds });
    await moveDavShelfEntries(entryIds, url, token);
    await settleMovedReadingData();
  } finally {
    const active = getActiveShelfEntry();
    if (active?.type === 'dav') {
      void openEmbeddedPCloudShelf(active);
    }
  }
}
