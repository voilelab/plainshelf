import { onScopeDispose, ref, watch, type Ref } from 'vue';

const SEARCH_DEBOUNCE_MS = 300;

export function useBooksSearch(searchQuery: Readonly<Ref<string>>, commit: (search: string) => void) {
  const searchInputValue = ref<string>(searchQuery.value);
  let lastCommitted = searchQuery.value;
  let composing = false;
  let commitTimer: ReturnType<typeof setTimeout> | undefined;

  function cancelPendingCommit(): void {
    clearTimeout(commitTimer);
    commitTimer = undefined;
  }

  function commitSearch(): void {
    cancelPendingCommit();
    const search = searchInputValue.value.trim();
    if (search === searchQuery.value) {
      return;
    }
    lastCommitted = search;
    commit(search);
  }

  function scheduleCommit(): void {
    cancelPendingCommit();
    if (!composing && searchInputValue.value.trim() !== searchQuery.value) {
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

  function showNavigatedSearch(search: string): void {
    const hasUncommittedInput = composing || commitTimer !== undefined;
    if (search === searchInputValue.value.trim() || (hasUncommittedInput && search === lastCommitted)) {
      return;
    }
    cancelPendingCommit();
    searchInputValue.value = search;
  }

  watch(searchInputValue, scheduleCommit, { flush: 'sync' });
  watch(searchQuery, showNavigatedSearch);
  onScopeDispose(cancelPendingCommit);

  return {
    searchInputValue,
    cancelPendingCommit,
    onCompositionStart,
    onCompositionEnd,
    onSearchEnter,
    clearSearch
  };
}
