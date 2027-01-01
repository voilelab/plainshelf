/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { getShowNsfwOnDevice, setShowNsfwOnDevice } from '@/storage/deviceNsfw';
import { useDeviceNsfwPreference } from './useDeviceNsfwPreference';

describe('useDeviceNsfwPreference', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setShowNsfwOnDevice(false);
    window.localStorage.clear();
  });

  it('defaults to hiding adult content when nothing is stored', () => {
    expect(getShowNsfwOnDevice()).toBe(false);
    expect(useDeviceNsfwPreference().showNsfw.value).toBe(false);
  });

  it('persists the choice to localStorage and reads it back', () => {
    setShowNsfwOnDevice(true);

    expect(getShowNsfwOnDevice()).toBe(true);
    expect(useDeviceNsfwPreference().showNsfw.value).toBe(true);
    expect(window.localStorage.getItem('show-nsfw-device')).toBe('true');

    setShowNsfwOnDevice(false);
    expect(getShowNsfwOnDevice()).toBe(false);
    expect(window.localStorage.getItem('show-nsfw-device')).toBe('false');
  });
});
