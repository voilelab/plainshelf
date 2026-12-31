import { onBeforeUnmount, onMounted, readonly, ref, type Ref } from 'vue';

const MIN_KEYBOARD_HEIGHT = 150;
const BLUR_SETTLE_MS = 500;
const TEXT_ENTRY =
  'textarea, [contenteditable="true"], input:not([type="button"], [type="checkbox"], [type="color"], [type="file"], [type="radio"], [type="range"], [type="reset"], [type="submit"])';

function textEntryFocused(): boolean {
  return document.activeElement?.matches(TEXT_ENTRY) ?? false;
}

export function useSoftKeyboard(enabled: boolean): Readonly<Ref<boolean>> {
  const open = ref(false);
  if (!enabled) return readonly(open);

  let width = window.innerWidth;
  let fullHeight = window.innerHeight;
  let blurTimer: number | undefined;

  function onResize(): void {
    const height = window.innerHeight;
    if (window.innerWidth !== width) {
      width = window.innerWidth;
      fullHeight = open.value ? height + MIN_KEYBOARD_HEIGHT : height;
    }
    fullHeight = Math.max(fullHeight, height);
    const shrunk = fullHeight - height >= MIN_KEYBOARD_HEIGHT;
    open.value = shrunk && (open.value || textEntryFocused());
  }

  function onFocusOut(): void {
    window.clearTimeout(blurTimer);
    blurTimer = window.setTimeout(() => {
      if (!open.value || textEntryFocused()) return;
      open.value = false;
      fullHeight = window.innerHeight;
    }, BLUR_SETTLE_MS);
  }

  onMounted(() => {
    window.addEventListener('resize', onResize);
    document.addEventListener('focusout', onFocusOut);
  });
  onBeforeUnmount(() => {
    window.clearTimeout(blurTimer);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('focusout', onFocusOut);
  });

  return readonly(open);
}
