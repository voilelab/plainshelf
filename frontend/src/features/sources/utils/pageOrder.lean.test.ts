import { describe, expect, it } from 'vitest';
import vectors from './pageOrder.vectors.json';
import { dropDestination, movePage, type PageDropSide } from './pageOrder';

interface PageOrderVector {
  length: number;
  from: number;
  target: number;
  side: PageDropSide;
  destination: number;
  result: number[];
}

const cases = vectors as PageOrderVector[];

describe('pageOrder matches the Lean model', () => {
  it('covers every drop on lists up to five pages', () => {
    expect(cases.length).toBe(110);
    for (const vector of cases) {
      const label = `${vector.length} pages, ${vector.from} onto ${vector.target} ${vector.side}`;
      const names = Array.from({ length: vector.length }, (_unused, index) => String(index));
      const destination = dropDestination(vector.from, vector.target, vector.side);
      expect(destination, label).toBe(vector.destination);
      expect(movePage(names, vector.from, destination), label).toEqual(vector.result.map(String));
    }
  });
});
