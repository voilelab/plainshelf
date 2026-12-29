import { ref } from 'vue';
import { getPreference, setPreference, subscribePreference } from '@/storage/preferences';

const STORAGE_KEY = 'app-palette';

export const APP_PALETTES = ['beige', 'lavender'] as const;

export type AppPalette = (typeof APP_PALETTES)[number];

export function parseAppPalette(rawValue: string | null): AppPalette {
  return (APP_PALETTES as readonly string[]).includes(rawValue ?? '') ? (rawValue as AppPalette) : 'beige';
}

const appPalette = ref<AppPalette>('beige');

function applyAppPalette(palette: AppPalette): void {
  appPalette.value = palette;
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (palette === 'beige') {
    root.removeAttribute('data-palette');
  } else {
    root.setAttribute('data-palette', palette);
  }
}

function setAppPalette(palette: AppPalette): void {
  applyAppPalette(palette);
  setPreference(STORAGE_KEY, palette === 'beige' ? null : palette);
}

export function initAppPalette(): void {
  applyAppPalette(parseAppPalette(getPreference(STORAGE_KEY)));
  subscribePreference(STORAGE_KEY, (value) => applyAppPalette(parseAppPalette(value)));
}

export function useAppPalette() {
  return { palette: appPalette, setPalette: setAppPalette };
}
