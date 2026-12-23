import { describe, expect, it } from 'vitest';

import { missingDefaults, sameIgnoredDirs, trimIgnoredDirs } from './ignoredDirs';

const DEFAULTS = [
  { name: '@eaDir', reason: '' },
  { name: '#recycle', reason: '' },
  { name: 'lost+found', reason: '' }
];

describe('missingDefaults', () => {
  it('names the defaults a replacing list leaves out', () => {
    expect(missingDefaults([{ name: '@eaDir', reason: '' }, { name: '@Snapshot', reason: '' }], DEFAULTS))
      .toEqual(['#recycle', 'lost+found']);
  });

  it('matches names without regard to case or surrounding spaces', () => {
    expect(missingDefaults([{ name: ' @EADIR ', reason: '' }, { name: '#Recycle', reason: '' }, { name: 'LOST+FOUND', reason: '' }], DEFAULTS))
      .toEqual([]);
  });

  it('counts an empty list as leaving out every default', () => {
    expect(missingDefaults([], DEFAULTS)).toEqual(['@eaDir', '#recycle', 'lost+found']);
  });
});

describe('sameIgnoredDirs', () => {
  it('compares names, reasons and order', () => {
    const list = [{ name: 'a', reason: 'x' }, { name: 'b', reason: '' }];
    expect(sameIgnoredDirs(list, list.map((dir) => ({ ...dir })))).toBe(true);
    expect(sameIgnoredDirs(list, [list[1], list[0]])).toBe(false);
    expect(sameIgnoredDirs(list, [{ name: 'a', reason: 'y' }, list[1]])).toBe(false);
  });
});

describe('trimIgnoredDirs', () => {
  it('trims names and reasons', () => {
    expect(trimIgnoredDirs([{ name: ' a ', reason: ' why ' }])).toEqual([{ name: 'a', reason: 'why' }]);
  });
});
