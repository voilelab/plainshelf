import { ref } from 'vue';
import type { FolderMeta } from '@/api/folders';
import { getBookshelfProvider } from '@/providers';
import { createShelfInitRetry, isShelfInitializing } from './shelfInitRetry';
import { t } from '@/i18n';

const folders = ref<string[]>([]);
const folderMetaError = ref('');
const folderMeta = ref<Record<string, FolderMeta>>({});
const loading = ref(false);
const error = ref('');
const loaded = ref(false);

const initRetry = createShelfInitRetry();
let listGeneration = 0;
let metaGeneration = 0;

async function run(isAutoRetry: boolean): Promise<void> {
  const generation = ++listGeneration;
  if (isAutoRetry) {
    initRetry.cancel();
  } else {
    initRetry.reset();
  }
  loading.value = true;
  error.value = '';

  try {
    const provider = getBookshelfProvider();
    const [listed, applyMeta] = await Promise.all([provider.listFolders(), loadFolderMeta()]);
    if (generation !== listGeneration) return;
    folders.value = listed;
    applyMeta();
    loaded.value = true;
    initRetry.reset();
  } catch (err) {
    if (generation !== listGeneration) return;
    if (isShelfInitializing(err)) {
      if (initRetry.schedule(() => void run(true), err)) {
        return;
      }
      error.value = t('layout.folderErrors.shelfNotReady');
    } else {
      error.value = err instanceof Error ? err.message : t('layout.folderErrors.loadFailed');
    }
  } finally {
    if (generation === listGeneration && !initRetry.pending) {
      loading.value = false;
    }
  }
}

async function loadFolderMeta(): Promise<() => void> {
  const generation = ++metaGeneration;
  folderMetaError.value = '';
  const provider = getBookshelfProvider();
  let meta: Record<string, FolderMeta> = {};
  if (provider.listFolderMeta) {
    try {
      meta = (await provider.listFolderMeta()).folders;
    } catch {
      if (generation === metaGeneration) {
        folderMetaError.value = t('layout.folderOrder.reloadFailed');
      }
    }
  }
  return () => {
    if (generation === metaGeneration) folderMeta.value = meta;
  };
}

async function fetchFolderMeta(): Promise<void> {
  const applyMeta = await loadFolderMeta();
  applyMeta();
}

async function fetchFolders(): Promise<void> {
  await run(false);
}

export function useFolderStore() {
  return {
    folders,
    folderMeta,
    folderMetaError,
    loading,
    error,
    loaded,
    fetchFolders,
    fetchFolderMeta
  };
}
