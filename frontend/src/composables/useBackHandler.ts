import { onBeforeUnmount, toValue, watch, type MaybeRefOrGetter } from 'vue';

const OPEN_LAYER_SELECTOR = ['dialog', 'alertdialog', 'menu', 'listbox']
  .map((role) => `[role="${role}"][data-state="open"]`)
  .join();

const handlers: Array<() => void> = [];

export function useBackHandler(active: MaybeRefOrGetter<boolean>, handler: () => void): void {
  const entry = () => handler();

  function remove(): void {
    const index = handlers.indexOf(entry);
    if (index !== -1) handlers.splice(index, 1);
  }

  watch(() => toValue(active), (isActive) => {
    remove();
    if (isActive) handlers.push(entry);
  }, { immediate: true, flush: 'sync' });

  onBeforeUnmount(remove);
}

export function handleBack(): boolean {
  if (document.querySelector(OPEN_LAYER_SELECTOR)) {
    // Reka UI 2.10.5 DismissableLayer has no close API; it listens for Escape on window and only its top layer reacts.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    return true;
  }
  const latest = handlers.at(-1);
  latest?.();
  return latest !== undefined;
}
