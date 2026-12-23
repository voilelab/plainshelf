import { booleanPreference, preferenceRef } from './preferenceRef';

const showNsfw = preferenceRef('show-nsfw-device', booleanPreference(false));

export function getShowNsfwOnDevice(): boolean {
  return showNsfw.reload();
}

export function setShowNsfwOnDevice(value: boolean): void {
  showNsfw.set(value);
}

export function useDeviceNsfwPreference() {
  return {
    showNsfw: showNsfw.value,
    setShowNsfw: setShowNsfwOnDevice
  };
}
