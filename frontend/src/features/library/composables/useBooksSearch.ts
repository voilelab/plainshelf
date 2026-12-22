import { onScopeDispose, ref, watch } from 'vue';

const SEARCH_DEBOUNCE_MS = 300;

export function useBooksSearch(initialSearchValue = '') {
  const searchInputValue = ref<string>(initialSearchValue);
  const committedSearch = ref<string>(searchInputValue.value.trim());
  let composing = false;
  let commitTimer: ReturnType<typeof setTimeout> | undefined;

  function cancelPendingCommit(): void {
    clearTimeout(commitTimer);
    commitTimer = undefined;
  }

  function commitSearch(): void {
    cancelPendingCommit();
    committedSearch.value = searchInputValue.value.trim();
  }

  function scheduleCommit(): void {
    cancelPendingCommit();
    if (!composing) {
      commitTimer = setTimeout(commitSearch, SEARCH_DEBOUNCE_MS);
    }
  }

  function onCompositionStart(): void {
    composing = true;
    cancelPendingCommit();
  }

  function onCompositionEnd(): void {
    composing = false;
    scheduleCommit();
  }

  function onSearchEnter(event: KeyboardEvent): void {
    if (event.isComposing) {
      return;
    }

    event.preventDefault();
    commitSearch();
  }

  function clearSearch(): void {
    searchInputValue.value = '';
    commitSearch();
  }

  watch(searchInputValue, scheduleCommit);
  onScopeDispose(cancelPendingCommit);

  return {
    searchInputValue,
    committedSearch,
    cancelPendingCommit,
    onCompositionStart,
    onCompositionEnd,
    onSearchEnter,
    clearSearch
  };
}
