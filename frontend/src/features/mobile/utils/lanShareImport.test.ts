import { describe, expect, it } from 'vitest';
import type { DavShelfEntry } from '@/providers/mobile/mobileConfig';
import { judgeMove, matchReconnect, planLanShareImport } from './lanShareImport';

const entry: DavShelfEntry = {
  id: 'saved',
  type: 'dav',
  name: 'Mine',
  davSource: 'plainshelf',
  davUrl: 'http://192.168.1.20:20001/dav/comics'
};
const shared = (id: string, host: string) => ({ id, name: id, url: `http://${host}:20001/dav/${id}/` });
const match = (...shelves: ReturnType<typeof shared>[]) => matchReconnect(entry, planLanShareImport(shelves, [entry]));

describe('matching a share to the shelf being reconnected', () => {
  it('prefers the saved address over the shelf ID', () => {
    expect(match(shared('novels', '192.168.1.20'), shared('comics', '192.168.1.20'))).toEqual({ kind: 'sameAddress' });
  });

  it('finds the same shelf ID at another address', () => {
    const moved = shared('comics', '192.168.1.77');
    expect(match(shared('novels', '192.168.1.77'), moved)).toEqual({ kind: 'moved', shelf: moved });
  });

  it('finds nothing when the share lacks the shelf ID', () => {
    expect(match(shared('novels', '192.168.1.77'))).toEqual({ kind: 'notShared' });
  });
});

describe('judging a new address by its books', () => {
  it.each([
    [{ books: 12, saved: 10, shared: 10 }, 'overlap'],
    [{ books: 5, saved: 10, shared: 5 }, 'overlap'],
    [{ books: 12, saved: 10, shared: 4 }, 'different'],
    [{ books: 12, saved: 10, shared: 0 }, 'different'],
    [{ books: 12, saved: 0, shared: 0 }, 'noSavedBooks'],
    [{ books: 0, saved: 10, shared: 0 }, 'emptyShelf']
  ] as const)('%j is %s', (comparison, verdict) => {
    expect(judgeMove(comparison)).toBe(verdict);
  });
});
