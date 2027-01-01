import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DavShelfEntry, ShelfEntry } from '@/providers/mobile/mobileConfig';

const mocks = vi.hoisted(() => ({
  scope: vi.fn(), move: vi.fn(), save: vi.fn(), settle: vi.fn(), open: vi.fn(),
  entries: [] as unknown[], active: null as unknown
}));
vi.mock('@/providers/mobile/localShelf', () => ({
  LocalShelf: { sourceShelfOfflineScope: mocks.scope, moveShareOffline: mocks.move }
}));
vi.mock('@/providers/mobile/embeddedPCloud', () => ({ openEmbeddedPCloudShelf: mocks.open }));
vi.mock('@/providers/mobile/mobileConfig', () => ({
  getShelfEntries: () => mocks.entries,
  getActiveShelfEntry: () => mocks.active,
  moveDavShelfEntries: mocks.save
}));
vi.mock('@/providers/mobile/movedReadingData', () => ({ settleMovedReadingData: mocks.settle }));
import { moveSharedShelf } from './moveSharedShelf';

const oldUrl = 'http://192.168.1.20/dav/one';
const newUrl = 'http://192.168.1.77/dav/one/';
const target: DavShelfEntry = { id: 'target', type: 'dav', name: '', davSource: 'plainshelf', davUrl: oldUrl };
const alias: DavShelfEntry = { ...target, id: 'alias', davUrl: `${oldUrl}/` };
const other: DavShelfEntry = { ...target, id: 'other', davUrl: 'http://192.168.1.20/dav/two' };
const cloud = { id: 'cloud', type: 'pcloud' } as ShelfEntry;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.entries = [cloud, target, alias, other];
  mocks.active = target;
  mocks.scope.mockImplementation(async ({ url }: { url: string }) => ({ scope: url.replace(/\/*$/, '/') }));
  mocks.move.mockResolvedValue(undefined);
  mocks.save.mockResolvedValue(undefined);
  mocks.open.mockResolvedValue(true);
});

describe('moving a shared shelf to a new address', () => {
  it('moves the downloads, then every entry that shares them, then the reading data, then reopens the shelf', async () => {
    await moveSharedShelf(target, newUrl, 'token');
    expect(mocks.move).toHaveBeenCalledWith({ fromUrl: oldUrl, toUrl: newUrl, entryIds: ['target', 'alias'] });
    expect(mocks.save).toHaveBeenCalledWith(['target', 'alias'], newUrl, 'token');
    expect(mocks.move.mock.invocationCallOrder[0]).toBeLessThan(mocks.save.mock.invocationCallOrder[0]);
    expect(mocks.save.mock.invocationCallOrder[0]).toBeLessThan(mocks.settle.mock.invocationCallOrder[0]);
    expect(mocks.settle.mock.invocationCallOrder[0]).toBeLessThan(mocks.open.mock.invocationCallOrder[0]);
  });

  it('saves nothing when the downloads could not be moved', async () => {
    mocks.move.mockRejectedValue(new Error('occupied'));
    await expect(moveSharedShelf(target, newUrl, 'token')).rejects.toThrow('occupied');
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('reopens the shelf at its saved address when saving fails, which returns its downloads', async () => {
    mocks.save.mockRejectedValue(new Error('full'));
    await expect(moveSharedShelf(target, newUrl, 'token')).rejects.toThrow('full');
    expect(mocks.settle).not.toHaveBeenCalled();
    expect(mocks.open).toHaveBeenCalledWith(target);
  });
});
