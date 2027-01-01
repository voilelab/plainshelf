import { cacheScopeKeyForEntry } from '@/providers/mobile/cacheScope';
import { forgetPreviousDavUrls, getShelfEntries } from '@/providers/mobile/mobileConfig';
import { moveReadHistory } from '@/storage/readHistory';
import { moveLocalReadingProgress } from '@/storage/readingProgress';
import { moveReadingStats } from '@/storage/readingStats';

async function moveReadingData(fromKey: string, toKey: string): Promise<void> {
  await moveLocalReadingProgress(fromKey, toKey);
  await moveReadHistory(fromKey, toKey);
  await moveReadingStats(fromKey, toKey);
}

export async function settleMovedReadingData(): Promise<void> {
  const entries = getShelfEntries();
  const keysInUse = new Set(entries.map(cacheScopeKeyForEntry));
  const settled: string[] = [];
  try {
    for (const entry of entries) {
      if (entry.type !== 'dav' || !entry.previousDavUrls) {
        continue;
      }
      for (const davUrl of entry.previousDavUrls) {
        const fromKey = cacheScopeKeyForEntry({ ...entry, davUrl });
        if (!keysInUse.has(fromKey)) {
          await moveReadingData(fromKey, cacheScopeKeyForEntry(entry));
        }
      }
      settled.push(entry.id);
    }
    if (settled.length > 0) {
      await forgetPreviousDavUrls(settled);
    }
  } catch (err) {
    console.error('Could not move the reading data to the new shelf address; the next start retries.', err);
  }
}
