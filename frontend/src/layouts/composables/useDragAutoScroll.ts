import { onBeforeUnmount } from 'vue';
import { isDragLeavingElement } from '@/utils/sidebarDrop';

const EDGE_PX = 48;
const MAX_STEP_PX = 14;
const DRAG_SILENCE_MS = 600;

function edgeScrollStep(pointerY: number, top: number, bottom: number): number {
  const edge = Math.min(EDGE_PX, (bottom - top) / 3);
  const above = top + edge - pointerY;
  const below = pointerY - (bottom - edge);
  if (above > 0) return -Math.ceil(MAX_STEP_PX * Math.min(1, above / edge));
  if (below > 0) return Math.ceil(MAX_STEP_PX * Math.min(1, below / edge));
  return 0;
}

function scrollableAncestor(target: EventTarget | null, boundary: EventTarget | null): HTMLElement | null {
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (
      el instanceof HTMLElement &&
      el.scrollHeight > el.clientHeight &&
      /auto|scroll/.test(getComputedStyle(el).overflowY)
    ) {
      return el;
    }
    if (el === boundary) return null;
  }
  return null;
}

export function useDragAutoScroll() {
  let frame = 0;
  let step = 0;
  let scroller: HTMLElement | null = null;
  let lastDragAt = 0;

  function stop(): void {
    cancelAnimationFrame(frame);
    frame = 0;
    scroller = null;
  }

  function tick(): void {
    if (!scroller || step === 0 || performance.now() - lastDragAt > DRAG_SILENCE_MS) {
      stop();
      return;
    }
    scroller.scrollTop += step;
    frame = requestAnimationFrame(tick);
  }

  function onDragOver(event: DragEvent): void {
    scroller = scrollableAncestor(event.target, event.currentTarget);
    if (!scroller) {
      stop();
      return;
    }
    const rect = scroller.getBoundingClientRect();
    step = edgeScrollStep(event.clientY, rect.top, rect.bottom);
    lastDragAt = performance.now();
    if (!frame && step !== 0) {
      frame = requestAnimationFrame(tick);
    }
  }

  function onDragLeave(event: DragEvent): void {
    if (isDragLeavingElement(event)) {
      stop();
    }
  }

  onBeforeUnmount(stop);

  return { onDragOver, onDragLeave, stop };
}
