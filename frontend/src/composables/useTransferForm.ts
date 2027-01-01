import { computed, ref, watch } from 'vue';
import type { BookTransferMode } from '@/api/books';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { bookshelfWriter } from '@/providers';

export function useTransferForm(isOpen: () => boolean, foldersFailedText: () => string) {
  const { selectedShelfReadOnly, ensureShelvesLoaded } = useShelvesStore();

  const targetShelfId = ref('');
  const targetFolder = ref('/');
  const mode = ref<BookTransferMode>('copy');
  const shelfFolders = ref<string[]>([]);
  const loadingFolders = ref(false);
  const folderError = ref('');
  let latestRequest = 0;

  const moveAvailable = computed(() => !selectedShelfReadOnly.value);
  const effectiveMode = computed<BookTransferMode>(() => (moveAvailable.value ? mode.value : 'copy'));
  const canSubmit = computed(() => targetShelfId.value !== '' && !loadingFolders.value);

  function resetFolders(): void {
    latestRequest += 1;
    targetFolder.value = '/';
    shelfFolders.value = [];
    loadingFolders.value = false;
    folderError.value = '';
  }

  async function loadFolders(shelfID: string): Promise<void> {
    const request = latestRequest;
    loadingFolders.value = true;
    try {
      const folders = await bookshelfWriter().listShelfFolders(shelfID);
      if (request === latestRequest) {
        shelfFolders.value = folders.filter((folder) => folder && folder !== '/');
      }
    } catch (err) {
      if (request === latestRequest) {
        folderError.value = err instanceof Error ? err.message : foldersFailedText();
      }
    } finally {
      if (request === latestRequest) {
        loadingFolders.value = false;
      }
    }
  }

  watch(isOpen, (open) => {
    if (!open) {
      return;
    }
    targetShelfId.value = '';
    mode.value = 'copy';
    resetFolders();
    void ensureShelvesLoaded();
  });

  watch(targetShelfId, (shelfID) => {
    resetFolders();
    if (shelfID) {
      void loadFolders(shelfID);
    }
  });

  return {
    targetShelfId,
    targetFolder,
    mode,
    shelfFolders,
    loadingFolders,
    folderError,
    moveAvailable,
    effectiveMode,
    canSubmit
  };
}
