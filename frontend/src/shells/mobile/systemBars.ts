import { watch } from 'vue';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { screenBackdrop } from '@/composables/useScreenBackdrop';

export function installSystemBars(): void {
  watch(
    screenBackdrop,
    (backdrop) => {
      const style = backdrop === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
      SystemBars.setStyle({ style }).catch((err) => console.warn('Failed to style the system bars', err));
    },
    { immediate: true }
  );
}
