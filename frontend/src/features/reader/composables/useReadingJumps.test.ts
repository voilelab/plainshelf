import { describe, expect, it } from 'vitest';
import { useReadingJumps } from './useReadingJumps';

describe('useReadingJumps', () => {
  it('walks back and forward through the places jumped from', () => {
    const jumps = useReadingJumps();
    expect(jumps.canJumpBack.value).toBe(false);
    expect(jumps.back(0)).toBeNull();
    expect(jumps.forward(0)).toBeNull();

    jumps.record(10, 500);
    jumps.record(520, 900);

    expect(jumps.back(905)).toBe(520);
    expect(jumps.back(520)).toBe(10);
    expect(jumps.canJumpBack.value).toBe(false);
    expect(jumps.forward(10)).toBe(520);
    expect(jumps.forward(520)).toBe(905);
    expect(jumps.canJumpForward.value).toBe(false);
  });

  it('drops the places ahead once a new jump is made', () => {
    const jumps = useReadingJumps();
    jumps.record(10, 500);
    jumps.back(500);
    jumps.record(10, 700);

    expect(jumps.canJumpForward.value).toBe(false);
    expect(jumps.back(700)).toBe(10);
  });

  it('ignores a jump that goes nowhere', () => {
    const jumps = useReadingJumps();
    jumps.record(10, 10);
    expect(jumps.canJumpBack.value).toBe(false);
  });

  it('treats an extended jump as one until the reader moves in between', () => {
    const jumps = useReadingJumps();
    jumps.record(10, 100, 'keyboard');
    jumps.record(100, 200, 'keyboard');
    jumps.record(250, 300, 'keyboard');

    expect(jumps.back(300)).toBe(250);
    expect(jumps.back(250)).toBe(10);
    expect(jumps.canJumpBack.value).toBe(false);
  });

  it('keeps the landing place of an ordinary jump when the next one extends', () => {
    const jumps = useReadingJumps();
    jumps.record(10, 100);
    jumps.record(100, 101, 'keyboard');
    jumps.record(101, 102, 'keyboard');

    expect(jumps.back(102)).toBe(100);
    expect(jumps.back(100)).toBe(10);
  });

  it('returns past a whole run of search hits, however far the reader strayed between them', () => {
    const jumps = useReadingJumps();
    jumps.record(10, 100, 'search');
    jumps.record(140, 200, 'search');
    jumps.record(200, 300, 'search');
    expect(jumps.back(300)).toBe(10);

    jumps.record(10, 100, 'search');
    jumps.endRun();
    jumps.record(150, 200, 'search');
    expect(jumps.back(200)).toBe(150);
    expect(jumps.back(150)).toBe(10);
  });

  it('forgets everything when cleared', () => {
    const jumps = useReadingJumps();
    jumps.record(10, 100);
    jumps.record(100, 200);
    jumps.back(200);
    jumps.clear();
    expect([jumps.canJumpBack.value, jumps.canJumpForward.value]).toEqual([false, false]);
  });
});
