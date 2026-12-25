// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => new Map<string, string>());
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: stored.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void stored.set(key, value),
    remove: async ({ key }: { key: string }) => void stored.delete(key)
  }
}));

import { cacheScopeKeyForEntry } from './cacheScope';
import { getShelfEntries, initMobileConfig, moveDavShelfEntries, type DavShelfEntry } from './mobileConfig';
import { settleMovedReadingData } from './movedReadingData';

const PROGRESS = 'plainshelf.readingProgress';
const HISTORY = 'plainshelf.readHistory';
const STATS = 'plainshelf.readingStats';
const DAY = '2026-12-20';

const newUrl = 'http://192.168.1.77/dav/one/';
const shelf: DavShelfEntry = { id: 'one', type: 'dav', name: '', davSource: 'plainshelf', davUrl: 'http://192.168.1.20/dav/one/' };
const other: DavShelfEntry = { ...shelf, id: 'two', davUrl: 'http://192.168.1.20/dav/two/' };
const oldKey = cacheScopeKeyForEntry(shelf);
const newKey = cacheScopeKeyForEntry({ ...shelf, davUrl: newUrl });
const otherKey = cacheScopeKeyForEntry(other);

function put(key: string, version: number, shelves: Record<string, unknown>): void {
  localStorage.setItem(key, JSON.stringify({ version, limit: 100, shelves }));
}
function shelvesOf(key: string): Record<string, unknown> {
  return JSON.parse(localStorage.getItem(key)!).shelves;
}
async function start(entries: DavShelfEntry[]): Promise<void> {
  stored.set('plainshelf.mobile.shelves', JSON.stringify(entries));
  await initMobileConfig();
}

const progress = { a: { offset: 40, at: 5 } };
const untouched = { z: { offset: 9, at: 9 } };

beforeEach(async () => {
  vi.restoreAllMocks();
  stored.clear();
  localStorage.clear();
  put(PROGRESS, 2, { [oldKey]: progress, [otherKey]: untouched });
  put(HISTORY, 1, { [oldKey]: ['b', 'a'], [otherKey]: ['z'] });
  put(STATS, 1, { [oldKey]: { [DAY]: 60 }, [otherKey]: { [DAY]: 5 } });
  await start([shelf, other]);
});

function expectMoved(): void {
  expect(shelvesOf(PROGRESS)).toEqual({ [newKey]: progress, [otherKey]: untouched });
  expect(shelvesOf(HISTORY)).toEqual({ [newKey]: ['b', 'a'], [otherKey]: ['z'] });
  expect(shelvesOf(STATS)).toEqual({ [newKey]: { [DAY]: 60 }, [otherKey]: { [DAY]: 5 } });
}

describe('reading data of a shelf at a new address', () => {
  it('follows the shelf and leaves other shelves alone', async () => {
    await moveDavShelfEntries(['one'], newUrl, 'token');
    await settleMovedReadingData();
    expectMoved();
    expect(getShelfEntries()).toEqual([{ ...shelf, davUrl: newUrl }, other]);
  });

  it('is moved at the next start when the app closed after the address was saved', async () => {
    await moveDavShelfEntries(['one'], newUrl, 'token');
    await initMobileConfig();
    await settleMovedReadingData();
    expectMoved();
  });

  it('counts reading time once when a failed move is retried', async () => {
    put(STATS, 1, { [oldKey]: { [DAY]: 60 }, [newKey]: { [DAY]: 30 }, [otherKey]: { [DAY]: 5 } });
    await moveDavShelfEntries(['one'], newUrl, 'token');
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const save = Storage.prototype.setItem;
    const failing = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === HISTORY) throw new Error('full');
      save.call(this, key, value);
    });
    await settleMovedReadingData();
    expect(logged).toHaveBeenCalled();
    expect(shelvesOf(HISTORY)).toHaveProperty([oldKey]);
    failing.mockRestore();

    await initMobileConfig();
    await settleMovedReadingData();
    await settleMovedReadingData();
    expect(shelvesOf(PROGRESS)).toEqual({ [newKey]: progress, [otherKey]: untouched });
    expect(shelvesOf(HISTORY)).toEqual({ [newKey]: ['b', 'a'], [otherKey]: ['z'] });
    expect(shelvesOf(STATS)).toEqual({ [newKey]: { [DAY]: 90 }, [otherKey]: { [DAY]: 5 } });
  });

  it('is gathered from every address left behind by unfinished moves', async () => {
    const middle = 'http://192.168.1.50/dav/one/';
    await moveDavShelfEntries(['one'], middle, 'token');
    await moveDavShelfEntries(['one'], newUrl, 'token');
    put(HISTORY, 1, { [oldKey]: ['a'], [cacheScopeKeyForEntry({ ...shelf, davUrl: middle })]: ['b'] });
    await settleMovedReadingData();
    expect(shelvesOf(HISTORY)).toEqual({ [newKey]: ['b', 'a'] });
  });

  it('stays put while another shelf uses the old address', async () => {
    await start([{ ...shelf, davUrl: newUrl, previousDavUrls: [shelf.davUrl] }, { ...shelf, id: 'successor' }]);
    await settleMovedReadingData();
    expect(shelvesOf(PROGRESS)).toEqual({ [oldKey]: progress, [otherKey]: untouched });
  });
});
