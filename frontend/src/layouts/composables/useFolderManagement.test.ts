import { afterEach, describe, expect, it, vi } from 'vitest';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { movedFolderDestination, renamedFolderDestination, useFolderManagement } from './useFolderManagement';

vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/providers/platformCapabilities', () => ({ getPlatformCapabilities: () => ({ openFolder: vi.fn() }) }));

describe('useFolderManagement open folder', () => {
  const { shelves, selectedShelfID } = useShelvesStore();

  afterEach(() => {
    shelves.value = [];
    selectedShelfID.value = '';
  });

  it.each([
    { kind: 'virtual', offered: false },
    { kind: 'local', offered: true }
  ] as const)('offers it on a $kind shelf: $offered', ({ kind, offered }) => {
    shelves.value = [{ id: 'shelf', name: 'Shelf', kind }];
    selectedShelfID.value = 'shelf';

    expect(useFolderManagement().canOpenFolder.value).toBe(offered);
  });
});

describe('renamedFolderDestination', () => {
  it('follows the renamed folder itself', () => {
    expect(renamedFolderDestination('fiction', 'fiction', 'stories')).toBe('stories');
  });

  it('follows a nested folder, keeping the part below the rename', () => {
    expect(renamedFolderDestination('fiction/quiet/river', 'fiction', 'stories')).toBe('stories/quiet/river');
  });

  it('keeps the parent path when renaming a nested folder', () => {
    expect(renamedFolderDestination('a/b/c', 'a/b', 'x')).toBe('a/x/c');
  });

  it('returns undefined when the current folder is unaffected', () => {
    expect(renamedFolderDestination('history', 'fiction', 'stories')).toBeUndefined();
    expect(renamedFolderDestination(undefined, 'fiction', 'stories')).toBeUndefined();
  });

  it('does not treat a name-prefix match as a descendant', () => {
    expect(renamedFolderDestination('fictional', 'fiction', 'stories')).toBeUndefined();
  });
});

describe('movedFolderDestination', () => {
  it('follows the moved folder under its new parent', () => {
    expect(movedFolderDestination('quiet', 'quiet', 'fiction')).toBe('fiction/quiet');
  });

  it('follows a nested folder below the moved one', () => {
    expect(movedFolderDestination('quiet/river', 'quiet', 'fiction')).toBe('fiction/quiet/river');
  });

  it('moves to the root when the target is /', () => {
    expect(movedFolderDestination('fiction/quiet', 'fiction/quiet', '/')).toBe('quiet');
  });

  it('returns undefined when the current folder is unaffected', () => {
    expect(movedFolderDestination('history', 'quiet', 'fiction')).toBeUndefined();
    expect(movedFolderDestination(undefined, 'quiet', 'fiction')).toBeUndefined();
  });

  it('returns undefined for a path with no name segment to move', () => {
    expect(movedFolderDestination('/', '/', 'fiction')).toBeUndefined();
  });

  it('does not treat a name-prefix match as a descendant', () => {
    expect(movedFolderDestination('quietly', 'quiet', 'fiction')).toBeUndefined();
  });
});
