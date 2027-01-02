import { isReaderInteractiveTarget } from '@/features/reader/utils/mobileReaderGestures';
import type { ScreenPageDirection } from '@/features/reader/utils/screenPage';

export function screenPageKeyDirection(event: KeyboardEvent, rtl = false): ScreenPageDirection | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  switch (event.key) {
    case 'ArrowRight':
      return rtl ? 'previous' : 'next';
    case 'ArrowLeft':
      return rtl ? 'next' : 'previous';
    case 'ArrowDown':
    case 'PageDown':
      return 'next';
    case 'ArrowUp':
    case 'PageUp':
      return 'previous';
    case ' ':
      if (isReaderInteractiveTarget(document.activeElement)) return null;
      return event.shiftKey ? 'previous' : 'next';
    default:
      return null;
  }
}

export function isJumpHistoryKey(event: KeyboardEvent): boolean {
  return event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
    (event.key === 'ArrowLeft' || event.key === 'ArrowRight');
}

export function isFindShortcut(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'f';
}
