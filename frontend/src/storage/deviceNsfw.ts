import { getPreference, setPreference } from './preferences';

export const SHOW_NSFW_PREFERENCE_KEY = 'show-nsfw-device';

export function getShowNsfwOnDevice(): boolean {
  return getPreference(SHOW_NSFW_PREFERENCE_KEY) === 'true';
}

export function setShowNsfwOnDevice(value: boolean): void {
  setPreference(SHOW_NSFW_PREFERENCE_KEY, String(value));
}
