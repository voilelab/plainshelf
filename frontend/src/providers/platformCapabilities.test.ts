// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { getPlatformCapabilities } from './platformCapabilities';

afterEach(() => {
  delete window.plainshelfDemoPlatform;
});

describe('getPlatformCapabilities in a browser', () => {
  it('has no shelf management on the plain web build', () => {
    expect(getPlatformCapabilities().shelves).toBeUndefined();
    expect(getPlatformCapabilities().openExternalUrl).toBeTypeOf('function');
  });

  it('cannot open files in other programs', () => {
    expect(getPlatformCapabilities().openSourceExternally).toBeUndefined();
  });

  it('takes shelf management from the wasm demo host page', () => {
    const chooseShelfDirectory = async () => 'My Books';
    const shelves = { browserStorage: true } as NonNullable<Window['plainshelfDemoPlatform']>['shelves'];
    window.plainshelfDemoPlatform = { shelves, chooseShelfDirectory };

    const platform = getPlatformCapabilities();
    expect(platform.shelves).toBe(shelves);
    expect(platform.chooseShelfDirectory).toBe(chooseShelfDirectory);
    expect(platform.openExternalUrl).toBeTypeOf('function');
    expect(getPlatformCapabilities()).toBe(platform);
  });
});
