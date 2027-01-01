import { afterEach, describe, expect, it } from 'vitest';
import { classifyReaderGesture, readerTapZone, isReaderInteractiveTarget } from './mobileReaderGestures';

const originalElement = globalThis.Element;

class TestElement {
  constructor(private readonly interactiveAncestor: string | null) {}

  closest(selector: string): TestElement | null {
    return this.interactiveAncestor && selector.includes(this.interactiveAncestor) ? this : null;
  }
}

afterEach(() => {
  Object.defineProperty(globalThis, 'Element', { configurable: true, value: originalElement });
});

describe('mobile reader gestures', () => {
  it('maps horizontal swipes to chapter navigation', () => {
    expect(classifyReaderGesture({ deltaX: -80, deltaY: 12, maxMovement: 81, durationMs: 240 })).toBe('next');
    expect(classifyReaderGesture({ deltaX: 80, deltaY: -12, maxMovement: 81, durationMs: 240 })).toBe('previous');
  });

  it('rejects short or mostly vertical movements', () => {
    expect(classifyReaderGesture({ deltaX: -59, deltaY: 0, maxMovement: 59, durationMs: 200 })).toBe('none');
    expect(classifyReaderGesture({ deltaX: -70, deltaY: 60, maxMovement: 92, durationMs: 200 })).toBe('none');
    expect(classifyReaderGesture({ deltaX: 8, deltaY: 70, maxMovement: 70, durationMs: 200 })).toBe('none');
  });

  it('accepts a swipe that lands exactly on the distance and axis thresholds', () => {
    expect(classifyReaderGesture({ deltaX: -60, deltaY: 0, maxMovement: 60, durationMs: 200 })).toBe('next');
    expect(classifyReaderGesture({ deltaX: 60, deltaY: 40, maxMovement: 72, durationMs: 200 })).toBe('previous');
    expect(classifyReaderGesture({ deltaX: 60, deltaY: 41, maxMovement: 73, durationMs: 200 })).toBe('none');
  });

  it('recognizes only short, stationary taps', () => {
    expect(classifyReaderGesture({ deltaX: 2, deltaY: 3, maxMovement: 4, durationMs: 200 })).toBe('tap');
    expect(classifyReaderGesture({ deltaX: 2, deltaY: 3, maxMovement: 11, durationMs: 200 })).toBe('none');
    expect(classifyReaderGesture({ deltaX: 2, deltaY: 3, maxMovement: 4, durationMs: 351 })).toBe('none');
  });

  it('accepts a tap that lands exactly on the movement and duration limits', () => {
    expect(classifyReaderGesture({ deltaX: 2, deltaY: 3, maxMovement: 10, durationMs: 350 })).toBe('tap');
  });

  it('toggles chrome anywhere in the central vertical band', () => {
    const bounds = { left: 20, top: 40, width: 400, height: 800 };
    expect(readerTapZone({ clientX: 120, clientY: 240 }, bounds)).toBe('center');
    expect(readerTapZone({ clientX: 320, clientY: 640 }, bounds)).toBe('center');
    expect(readerTapZone({ clientX: 220, clientY: 41 }, bounds)).toBe('center');
    expect(readerTapZone({ clientX: 220, clientY: 839 }, bounds)).toBe('center');
  });

  it('maps the left and right edges to page turns at every height', () => {
    const bounds = { left: 20, top: 40, width: 400, height: 800 };
    expect(readerTapZone({ clientX: 119, clientY: 440 }, bounds)).toBe('previous');
    expect(readerTapZone({ clientX: 321, clientY: 440 }, bounds)).toBe('next');
    expect(readerTapZone({ clientX: 119, clientY: 41 }, bounds)).toBe('previous');
    expect(readerTapZone({ clientX: 321, clientY: 839 }, bounds)).toBe('next');
  });

  it('treats code blocks and their descendants as interactive gesture targets', () => {
    Object.defineProperty(globalThis, 'Element', { configurable: true, value: TestElement });

    const codeBlock = new TestElement('.reader-md-code');
    const codeChild = new TestElement('.reader-md-code');
    expect(isReaderInteractiveTarget(codeBlock as unknown as EventTarget)).toBe(true);
    expect(isReaderInteractiveTarget(codeChild as unknown as EventTarget)).toBe(true);
    expect(isReaderInteractiveTarget(new TestElement(null) as unknown as EventTarget)).toBe(false);
  });

  it('leaves a drag on a slider to the slider', () => {
    Object.defineProperty(globalThis, 'Element', { configurable: true, value: TestElement });
    expect(isReaderInteractiveTarget(new TestElement('[role="slider"]') as unknown as EventTarget)).toBe(true);
  });

  it('treats a target that is not an element as non-interactive', () => {
    Object.defineProperty(globalThis, 'Element', { configurable: true, value: TestElement });

    expect(isReaderInteractiveTarget(null)).toBe(false);
    expect(isReaderInteractiveTarget({ closest: () => ({}) } as unknown as EventTarget)).toBe(false);
  });
});
