import {
  browserZoomed,
  classifyReaderGesture,
  isReaderInteractiveTarget,
  type ReaderTapPoint
} from '@/features/reader/utils/mobileReaderGestures';
import type { ScreenPageDirection } from '@/features/reader/utils/screenPage';

const CLICK_AFTER_TOUCH_MS = 800;

export interface EpubPageInput {
  onTap(point: ReaderTapPoint, clickCount: number, selecting: boolean): void;
  onSwipe(toward: ScreenPageDirection): void;
}

interface TrackedTouch {
  id: number;
  x: number;
  y: number;
  time: number;
  maxMovement: number;
}

function toOuterPoint(doc: Document, { clientX, clientY }: ReaderTapPoint): ReaderTapPoint {
  const view = doc.defaultView;
  const frame = view?.frameElement?.getBoundingClientRect();
  if (!view || !frame) return { clientX, clientY };
  const scale = view.innerWidth > 0 ? frame.width / view.innerWidth : 1;
  return { clientX: frame.left + clientX * scale, clientY: frame.top + clientY * scale };
}

export function listenToSectionInput(doc: Document, input: EpubPageInput): void {
  let touch: TrackedTouch | null = null;
  let ignoreClicksUntil = 0;
  const selecting = () => doc.getSelection()?.isCollapsed === false;

  doc.documentElement.style.touchAction = 'pinch-zoom';

  doc.addEventListener('click', (event) => {
    if (performance.now() < ignoreClicksUntil || event.button !== 0 || isReaderInteractiveTarget(event.target)) return;
    input.onTap(toOuterPoint(doc, event), event.detail, selecting());
  });

  doc.addEventListener('touchstart', (event) => {
    const first = event.touches[0];
    touch = event.touches.length === 1 && !isReaderInteractiveTarget(event.target)
      ? { id: first.identifier, x: first.clientX, y: first.clientY, time: performance.now(), maxMovement: 0 }
      : null;
  }, { passive: true });

  doc.addEventListener('touchmove', (event) => {
    if (event.touches.length !== 1) touch = null;
    if (!touch) return;
    const { clientX, clientY } = event.touches[0];
    touch.maxMovement = Math.max(touch.maxMovement, Math.hypot(clientX - touch.x, clientY - touch.y));
  }, { passive: true });

  doc.addEventListener('touchcancel', () => { touch = null; });

  doc.addEventListener('touchend', (event) => {
    ignoreClicksUntil = performance.now() + CLICK_AFTER_TOUCH_MS;
    const start = touch;
    touch = null;
    if (!start || event.touches.length > 0 || browserZoomed() || selecting()) return;
    const end = Array.from(event.changedTouches).find(({ identifier }) => identifier === start.id);
    if (!end) return;
    const deltaX = end.clientX - start.x;
    const deltaY = end.clientY - start.y;
    const gesture = classifyReaderGesture({
      deltaX,
      deltaY,
      maxMovement: Math.max(start.maxMovement, Math.hypot(deltaX, deltaY)),
      durationMs: performance.now() - start.time
    });
    if (gesture === 'tap') input.onTap(toOuterPoint(doc, end), 1, false);
    else if (gesture !== 'none') input.onSwipe(gesture);
  }, { passive: true });
}
