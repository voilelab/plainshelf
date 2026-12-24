import { onBeforeUnmount, ref } from 'vue';

const GESTURE_HINT_DURATION_MS = 4_000;

export function useGestureHint(seenStorageKey: string) {
  const showGestureHint = ref(false);
  let hintTimer: ReturnType<typeof setTimeout> | undefined;

  function clearHint(): void {
    showGestureHint.value = false;
    clearTimeout(hintTimer);
    hintTimer = undefined;
  }

  function showHint(): void {
    clearTimeout(hintTimer);
    showGestureHint.value = true;
    hintTimer = setTimeout(clearHint, GESTURE_HINT_DURATION_MS);
  }

  function showHintOnce(): void {
    if (window.localStorage.getItem(seenStorageKey) === '1') return;
    window.localStorage.setItem(seenStorageKey, '1');
    showHint();
  }

  onBeforeUnmount(() => clearTimeout(hintTimer));

  return { showGestureHint, showHint, clearHint, showHintOnce };
}
