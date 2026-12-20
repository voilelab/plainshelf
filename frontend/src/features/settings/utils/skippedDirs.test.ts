import { describe, expect, it } from 'vitest';

import { skippedDirPath, splitSkippedDirs } from './skippedDirs';

const dir = (folder: string, books: number | null) => ({ folder: folder.split('/'), rule: 'default' as const, reason: '', books });

describe('splitSkippedDirs', () => {
  it('puts directories holding books first, most books first, and the rest apart', () => {
    const { withBooks, rest } = splitSkippedDirs([
      dir('@eaDir', 0), dir('a/#recycle', 1), dir('b/@Snapshot', 5), dir('.git', null)
    ]);

    expect(withBooks.map(skippedDirPath)).toEqual(['b/@Snapshot', 'a/#recycle']);
    expect(rest.map(skippedDirPath)).toEqual(['@eaDir', '.git']);
  });

  it('finds nothing to warn about when no skipped directory holds a book', () => {
    expect(splitSkippedDirs([dir('@eaDir', 0)]).withBooks).toEqual([]);
  });
});

describe('skippedDirPath', () => {
  it('names a skipped shelf root as the root', () => {
    expect(skippedDirPath({ folder: [], rule: 'shelf_json', reason: '', books: 3 })).toBe('/');
  });
});
