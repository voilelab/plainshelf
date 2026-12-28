import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { useAppTheme } from '@/composables/useAppTheme';

type ScreenBackdrop = 'light' | 'dark';

const pageBackdrop = shallowRef<(() => ScreenBackdrop) | null>(null);
const systemPrefersDark = ref(false);

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  systemPrefersDark.value = query.matches;
  query.addEventListener('change', (event) => {
    systemPrefersDark.value = event.matches;
  });
}

const { theme } = useAppTheme();

const appBackdrop = computed<ScreenBackdrop>(() => {
  if (theme.value !== 'system') return theme.value;
  return systemPrefersDark.value ? 'dark' : 'light';
});

export const screenBackdrop = computed<ScreenBackdrop>(() => pageBackdrop.value?.() ?? appBackdrop.value);

export function useScreenBackdrop(backdrop: () => ScreenBackdrop): void {
  pageBackdrop.value = backdrop;
  onScopeDispose(() => {
    if (pageBackdrop.value === backdrop) pageBackdrop.value = null;
  });
}
