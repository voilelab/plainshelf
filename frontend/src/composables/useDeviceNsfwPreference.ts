import { setShowNsfwOnDevice, SHOW_NSFW_PREFERENCE_KEY } from '@/storage/deviceNsfw';
import { booleanPreference, preferenceRef } from './preferenceRef';

const showNsfw = preferenceRef(SHOW_NSFW_PREFERENCE_KEY, booleanPreference(false));

export function useDeviceNsfwPreference() {
  return {
    showNsfw: showNsfw.value,
    setShowNsfw: setShowNsfwOnDevice
  };
}
