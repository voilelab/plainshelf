import { computed } from 'vue';
import { booleanPreference, preferenceRef } from '@/composables/preferenceRef';
import { useShelfBackdrop } from '@/composables/useShelfBackdrop';

export function useMarginBackdrop() {
  const { current } = useShelfBackdrop();
  const preference = preferenceRef('reader-margin-backdrop', booleanPreference(false));

  const available = computed(() => current.value !== null);
  const enabled = computed(() => available.value && preference.value.value);
  const marginStyle = computed((): Record<string, string> => {
    const backdrop = current.value;
    if (!backdrop || !enabled.value) return {};
    return {
      '--reader-margin-fill':
        backdrop.kind === 'color'
          ? `var(--shelf-backdrop-${backdrop.swatch})`
          : `linear-gradient(var(--reader-margin-veil), var(--reader-margin-veil)), url("${backdrop.url}") center / cover no-repeat`
    };
  });

  return { available, enabled, marginStyle, setEnabled: preference.set };
}
