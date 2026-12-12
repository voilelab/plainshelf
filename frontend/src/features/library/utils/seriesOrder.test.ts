import { describe, expect, it } from 'vitest';
import { moveItem, rowDropDestination, seriesStartIndex } from './seriesOrder';

describe('moveItem', () => {
  it('moves an item to the target index', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });

  it('returns an unchanged copy for out-of-range or same-index moves', () => {
    const items = ['a', 'b'];
    expect(moveItem(items, 0, 0)).toEqual(items);
    expect(moveItem(items, -1, 1)).toEqual(items);
    expect(moveItem(items, 0, 2)).toEqual(items);
  });
});

describe('rowDropDestination', () => {
  it('accounts for the dragged row leaving its slot', () => {
    expect(rowDropDestination(0, 2, 'after')).toBe(2);
    expect(rowDropDestination(0, 2, 'before')).toBe(1);
    expect(rowDropDestination(3, 1, 'before')).toBe(1);
    expect(rowDropDestination(3, 1, 'after')).toBe(2);
  });
});

describe('seriesStartIndex', () => {
  it('keeps the lowest existing number', () => {
    expect(seriesStartIndex([{ series: { name: 'S', index: 3 } }, { series: { name: 'S', index: 2.5 } }])).toBe(2.5);
  });

  it('starts at 1 for an empty list', () => {
    expect(seriesStartIndex([])).toBe(1);
  });
});
