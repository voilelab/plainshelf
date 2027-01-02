const MOBILE_READER_TAP_DISTANCE = 10;
const MOBILE_READER_TAP_DURATION_MS = 350;
const MOBILE_READER_SWIPE_DISTANCE = 60;
const MOBILE_READER_SWIPE_AXIS_RATIO = 1.5;

type ReaderGesture = 'tap' | 'previous' | 'next' | 'none';

interface ReaderGestureInput {
  deltaX: number;
  deltaY: number;
  maxMovement: number;
  durationMs: number;
}

export interface ReaderTapPoint {
  clientX: number;
  clientY: number;
}

interface ReaderBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function classifyReaderGesture(input: ReaderGestureInput): ReaderGesture {
  const absX = Math.abs(input.deltaX);
  const absY = Math.abs(input.deltaY);

  if (absX >= MOBILE_READER_SWIPE_DISTANCE && absX >= absY * MOBILE_READER_SWIPE_AXIS_RATIO) {
    return input.deltaX < 0 ? 'next' : 'previous';
  }

  if (
    input.maxMovement <= MOBILE_READER_TAP_DISTANCE &&
    input.durationMs <= MOBILE_READER_TAP_DURATION_MS
  ) {
    return 'tap';
  }

  return 'none';
}

type ReaderTapZone = 'previous' | 'center' | 'next' | 'none';

export function readerTapZone(point: ReaderTapPoint, bounds: ReaderBounds): ReaderTapZone {
  if (bounds.width <= 0 || bounds.height <= 0) {
    return 'none';
  }

  const minX = bounds.left + bounds.width * 0.25;
  const maxX = bounds.left + bounds.width * 0.75;

  if (point.clientX < minX) return 'previous';
  if (point.clientX > maxX) return 'next';
  return 'center';
}

export function browserZoomed(): boolean {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

function isElement(target: EventTarget | null): target is Element {
  if (target instanceof Element) return true;
  const frame = (target as Node | null)?.ownerDocument?.defaultView;
  return !!frame && target instanceof frame.Element;
}

export function isReaderInteractiveTarget(target: EventTarget | null): boolean {
  if (!isElement(target)) {
    return false;
  }

  return Boolean(
    target.closest(
      'a, button, input, select, textarea, summary, .reader-md-code, [contenteditable="true"], [role="button"], [role="link"], [role="slider"]'
    )
  );
}
