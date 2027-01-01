import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { useAppTheme } from '@/composables/useAppTheme';

type ScreenBackdrop = 'light' | 'dark';

const openBackdrops = shallowRef<(() => ScreenBackdrop)[]>([]);
const systemPrefersDark = ref(false);

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  systemPrefersDark.value = query.matches;
  query.addEventListener('change', (event) => {
    systemPrefersDark.value = event.matches;
  });
}

const { theme } = useAppTheme();

export const appBackdrop = computed<ScreenBackdrop>(() => {
  if (theme.value !== 'system') return theme.value;
  return systemPrefersDark.value ? 'dark' : 'light';
});

export const screenBackdrop = computed<ScreenBackdrop>(() => openBackdrops.value.at(-1)?.() ?? appBackdrop.value);

export function useScreenBackdrop(backdrop: () => ScreenBackdrop): void {
  openBackdrops.value = [...openBackdrops.value, backdrop];
  onScopeDispose(() => {
    openBackdrops.value = openBackdrops.value.filter((open) => open !== backdrop);
  });
}
