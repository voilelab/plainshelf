import { booleanPreference, preferenceRef } from '@/composables/preferenceRef';

export function useComicSpread() {
  const twoPages = preferenceRef('reader-comic-two-pages', booleanPreference(false));
  const firstPageAlone = preferenceRef('reader-comic-first-page-alone', booleanPreference(true));

  return {
    twoPages: twoPages.value,
    firstPageAlone: firstPageAlone.value,
    toggleTwoPages: () => twoPages.set(!twoPages.value.value),
    toggleFirstPageAlone: () => firstPageAlone.set(!firstPageAlone.value.value)
  };
}
