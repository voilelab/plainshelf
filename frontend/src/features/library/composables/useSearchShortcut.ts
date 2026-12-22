import { onBeforeUnmount, onMounted, type Ref } from 'vue';

const TEXT_ENTRY = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const OPEN_OVERLAY = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

export function useSearchShortcut(searchInput: Readonly<Ref<HTMLInputElement | null>>): void {
  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.isComposing || event.defaultPrevented || !searchInput.value) return;
    if (document.activeElement?.closest(TEXT_ENTRY) || document.querySelector(OPEN_OVERLAY)) return;
    event.preventDefault();
    searchInput.value.focus();
  }

  onMounted(() => document.addEventListener('keydown', onKeydown));
  onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
}
