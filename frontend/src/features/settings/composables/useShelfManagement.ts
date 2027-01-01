import type { DesktopQRShelf, DesktopQRResult } from '@/api/desktop';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import { notifyImportFinished } from '@/utils/importNotification';
import type { DesktopAddShelfParams, DesktopShelfDetails } from '@/api/desktop';
import { computed, ref, watch } from 'vue';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useI18n } from '@/i18n';
import { isAbsoluteShelfPath } from '@/features/settings/utils/shelfPath';
import { lanShareParseErrorKey } from '@/utils/lanShareParseError';
import { useSourceCheck } from '@/composables/useSourceCheck';
import { shelfSourceCheckMessageKey, type ShelfSourceKind } from '@/utils/shelfSourceCheck';

interface ShelfRef {
  id: string;
  name: string;
  source?: string;
}

type ShelfLocationMode = 'new' | 'existing' | 'remote' | 'qr';
type AddShelfStep = 'pick' | 'form';

const SHELF_FOLDER_NOT_FOUND = 'SHELF_FOLDER_NOT_FOUND';
const SHELF_FOLDER_LOCKED = 'SHELF_FOLDER_LOCKED';
const SHELF_BUSY = 'SHELF_BUSY';
const SHELF_FOLDER_LISTED = /SHELF_FOLDER_LISTED:([\w-]+)/;

export function useShelfManagement() {
  const { t } = useI18n();
  const store = useShelvesStore();
  const { fetchBooks } = useBookStore();
  const { fetchFolders } = useFolderStore();
  const managementDetails = ref<DesktopShelfDetails[] | null>(null);
  const shelvesLoading = ref(false);
  const shelvesError = ref('');
  const shelves = computed(() =>
    managementDetails.value
      ? managementDetails.value.map((detail) => ({
          ...detail,
          readOnly: detail.read_only,
          credentialRefused: store.shelves.value.some((shelf) => shelf.id === detail.id && shelf.credentialRefused)
        }))
      : store.shelves.value.map((shelf) => ({
          ...shelf,
          source: '' as const,
          url: '',
          open_error: '',
          fixed: false
        }))
  );

  async function loadManagementDetails(): Promise<void> {
    const list = getPlatformCapabilities().shelves?.listShelfDetails;
    if (list) managementDetails.value = await list();
  }

  async function refreshShelves(ensure: boolean): Promise<void> {
    shelvesLoading.value = true;
    shelvesError.value = '';
    try {
      await (ensure ? store.ensureShelvesLoaded() : store.fetchShelves());
      await loadManagementDetails();
      shelvesError.value = store.error.value;
    } catch (err) {
      shelvesError.value = err instanceof Error ? err.message : t('settings.shelves.loadFailed');
    } finally {
      shelvesLoading.value = false;
    }
  }

  async function loadSelectedShelf(): Promise<void> {
    await Promise.all([fetchFolders(), fetchBooks()]);
  }

  async function fetchShelves(): Promise<void> {
    const previousID = store.selectedShelfID.value;
    await refreshShelves(false);
    const currentID = store.selectedShelfID.value;
    if (currentID && currentID !== previousID) {
      await loadSelectedShelf();
    }
  }

  async function reloadReconnected(ids: string[]): Promise<void> {
    const previousID = store.selectedShelfID.value;
    await fetchShelves();
    const selectedID = store.selectedShelfID.value;
    if (selectedID === previousID && ids.includes(selectedID)) {
      await loadSelectedShelf();
    }
  }

  async function addShelfAndSelect(params: DesktopAddShelfParams): Promise<void> {
    await store.ensureShelvesLoaded();
    const knownIDs = new Set(store.shelves.value.map((shelf) => shelf.id));
    await getPlatformCapabilities().shelves!.addShelf!(params);
    await fetchShelves();
    showAddShelfModal.value = false;
    resetAddShelfForm();

    const added = store.shelves.value.find((shelf) => !knownIDs.has(shelf.id));
    if (added && added.id !== store.selectedShelfID.value) {
      store.selectShelf(added.id);
      await loadSelectedShelf();
    }
  }

  const ensureShelvesLoaded = () => refreshShelves(true);
  const retryingShelfIDs = ref(new Set<string>());

  async function retryShelf(id: string): Promise<void> {
    const retry = getPlatformCapabilities().shelves?.retryShelf;
    if (!retry || retryingShelfIDs.value.has(id)) return;
    retryingShelfIDs.value = new Set([...retryingShelfIDs.value, id]);
    shelfOpError.value = '';
    const isVirtual = Boolean(shelves.value.find((shelf) => shelf.id === id)?.source);
    try {
      await retry(id);
      await fetchShelves();
    } catch {
      shelfOpError.value = t(
        isVirtual ? 'settings.shelves.virtualOpenFailed' : 'settings.shelves.localOpenFailed'
      );
      await fetchShelves();
    } finally {
      const next = new Set(retryingShelfIDs.value);
      next.delete(id);
      retryingShelfIDs.value = next;
    }
  }

  const shelfOpError = ref('');

  const removingShelfIDs = ref<Set<string>>(new Set());
  const pendingRemoveShelf = ref<ShelfRef | null>(null);
  const shelfRemoveModalError = ref('');

  const showAddShelfModal = ref(false);
  const newShelfName = ref('');
  const newShelfLocationMode = ref<ShelfLocationMode>('new');
  const newShelfDirectory = ref('');
  const newShelfReadOnly = ref(false);
  const newShelfSourceKind = ref<ShelfSourceKind>('plainshelf');
  const newShelfSourceURL = ref('');
  const newShelfSourceUsername = ref('');
  const newShelfSourceSecret = ref('');
  const addShelfStep = ref<AddShelfStep>('pick');
  const remoteCheck = useSourceCheck(
    {
      kind: newShelfSourceKind,
      url: newShelfSourceURL,
      username: newShelfSourceUsername,
      secret: newShelfSourceSecret
    },
    (params) => getPlatformCapabilities().shelves!.checkShelfSource!(params)
  );
  const addingShelf = ref(false);
  const qrText = ref('');
  const qrShelves = ref<DesktopQRShelf[]>([]);
  const qrResults = ref<DesktopQRResult[]>([]);
  let qrPreviewToken = 0;
  watch(qrText, () => {
    qrPreviewToken++;
    qrShelves.value = [];
    qrResults.value = [];
  }, { flush: 'sync' });

  async function previewQR(): Promise<void> {
    const text = qrText.value;
    const token = ++qrPreviewToken;
    addShelfError.value = '';
    try {
      const shelves = await getPlatformCapabilities().shelves!.previewLANShareQR!(text);
      if (token === qrPreviewToken) qrShelves.value = shelves;
    } catch (err) {
      if (token === qrPreviewToken) addShelfError.value = t(lanShareParseErrorKey(err));
    }
  }

  function qrStatus(status: string): string {
    if (status === 'added') return t('settings.shelves.qrAdded');
    if (status === 'updated') return t('mobileQR.tokenReplaced');
    if (status === 'exists') return t('settings.shelves.qrExists');
    if (status === 'failed') return t('settings.shelves.qrFailed');
    const key = shelfSourceCheckMessageKey({ code: status, books: 0 });
    return key ? t(key) : t('settings.shelves.qrFailed');
  }
  const sourceUsername = () =>
    newShelfSourceKind.value === 'webdav' ? newShelfSourceUsername.value.trim() : '';
  const addShelfError = ref('');

  watch(newShelfLocationMode, (mode) => {
    if (mode !== 'existing') {
      newShelfReadOnly.value = false;
    }
  });
  const newShelfIDPreview = ref('');
  const newShelfDefaultDirectory = ref('');
  let shelfIDPreviewToken = 0;

  const newShelfEffectiveDirectory = computed(() =>
    newShelfLocationMode.value === 'new'
      ? newShelfDefaultDirectory.value
      : newShelfDirectory.value.trim()
  );

  const browserStorage = () => getPlatformCapabilities().shelves?.browserStorage === true;

  const newShelfDirectoryError = computed(() => {
    if (newShelfLocationMode.value !== 'existing' || browserStorage()) {
      return '';
    }
    const dir = newShelfDirectory.value.trim();
    if (dir === '' || isAbsoluteShelfPath(dir)) {
      return '';
    }
    return t('settings.shelves.addShelfDirectoryNotAbsolute');
  });

  const canSubmitAddShelf = computed(() => {
    if (addShelfStep.value === 'pick') return false;
    if (newShelfLocationMode.value === 'qr') return qrShelves.value.length > 0;
    if (newShelfName.value.trim().length === 0) {
      return false;
    }
    if (newShelfLocationMode.value === 'remote') {
      return remoteCheck.ready.value;
    }
    const dir = newShelfEffectiveDirectory.value;
    if (browserStorage()) {
      return newShelfLocationMode.value === 'new' || dir.length > 0;
    }
    return dir.length > 0 && isAbsoluteShelfPath(dir);
  });

  async function refreshShelfIDPreview(name: string): Promise<void> {
    const token = ++shelfIDPreviewToken;
    newShelfIDPreview.value = '';
    newShelfDefaultDirectory.value = '';
    const platform = getPlatformCapabilities();
    if (!platform.shelves?.previewShelfID || name.trim().length === 0) {
      return;
    }
    try {
      const preview = await platform.shelves!.previewShelfID(name.trim());
      if (token === shelfIDPreviewToken) {
        newShelfIDPreview.value = preview.id;
        newShelfDefaultDirectory.value = preview.defaultPath;
      }
    } catch {
    }
  }

  watch(newShelfName, (name) => {
    void refreshShelfIDPreview(name);
  });

  const pendingModifyShelf = ref<ShelfRef | null>(null);
  const showModifyShelfModal = ref(false);
  const modifyShelfName = ref('');
  const modifyShelfScanInterval = ref('');
  const modifyShelfBookCheckInterval = ref('');
  const modifyShelfReadOnly = ref(false);
  const modifyShelfPath = ref('');
  const modifyShelfIsVirtual = ref(false);
  const modifyingShelf = ref(false);
  const modifyShelfError = ref('');
  const canSubmitModifyShelf = computed(() => modifyShelfName.value.trim().length > 0);

  function requestRemoveShelf(shelf: ShelfRef): void {
    shelfOpError.value = '';
    shelfRemoveModalError.value = '';
    pendingRemoveShelf.value = shelf;
  }

  function cancelRemoveShelf(): void {
    const shelf = pendingRemoveShelf.value;
    if (shelf && removingShelfIDs.value.has(shelf.id)) {
      return;
    }

    pendingRemoveShelf.value = null;
    shelfRemoveModalError.value = '';
  }

  function closeShelfFailure(err: unknown, fallback: string): string {
    if (!(err instanceof Error)) return fallback;
    return err.message.includes(SHELF_BUSY) ? t('settings.shelves.shelfBusy') : err.message;
  }

  async function confirmRemoveShelf(): Promise<void> {
    const shelf = pendingRemoveShelf.value;
    if (!shelf) {
      return;
    }
    const platform = getPlatformCapabilities();
    if (!platform.shelves?.removeShelf) {
      return;
    }

    removingShelfIDs.value = new Set([...removingShelfIDs.value, shelf.id]);

    shelfOpError.value = '';
    try {
      await platform.shelves!.removeShelf(shelf.id);
      await fetchShelves();
    } catch (err) {
      shelfOpError.value = closeShelfFailure(err, t('settings.shelves.removeFailed'));
    } finally {
      const next = new Set(removingShelfIDs.value);
      next.delete(shelf.id);
      removingShelfIDs.value = next;
      if (!shelfOpError.value) {
        pendingRemoveShelf.value = null;
        shelfRemoveModalError.value = '';
      } else {
        shelfRemoveModalError.value = shelfOpError.value;
      }
    }
  }

  function resetAddShelfForm(): void {
    qrText.value = '';
    qrShelves.value = [];
    qrResults.value = [];
    newShelfName.value = '';
    addShelfStep.value = 'pick';
    newShelfLocationMode.value = 'new';
    newShelfDirectory.value = '';
    newShelfReadOnly.value = false;
    newShelfSourceKind.value = 'plainshelf';
    newShelfSourceURL.value = '';
    newShelfSourceUsername.value = '';
    newShelfSourceSecret.value = '';
    remoteCheck.reset();
    addShelfError.value = '';
    shelfIDPreviewToken++;
    newShelfIDPreview.value = '';
    newShelfDefaultDirectory.value = '';
  }

  async function openShelfFolder(shelfID: string): Promise<void> {
    const platform = getPlatformCapabilities();
    if (!platform.openShelfFolder) {
      return;
    }
    shelfOpError.value = '';
    try {
      await platform.openShelfFolder(shelfID);
    } catch (err) {
      shelfOpError.value =
        err instanceof Error ? err.message : t('settings.shelves.openFolderFailed');
    }
  }

  function openAddShelfModal(): void {
    resetAddShelfForm();
    showAddShelfModal.value = true;
  }

  function pickShelfLocation(mode: ShelfLocationMode): void {
    newShelfLocationMode.value = mode;
    addShelfError.value = '';
    addShelfStep.value = 'form';
  }

  function backToShelfLocations(): void {
    if (addingShelf.value) {
      return;
    }
    addShelfError.value = '';
    addShelfStep.value = 'pick';
  }

  function closeAddShelfModal(): void {
    if (addingShelf.value) {
      return;
    }

    showAddShelfModal.value = false;
    resetAddShelfForm();
  }

  async function onBrowseShelfDirectory(): Promise<void> {
    const platform = getPlatformCapabilities();
    if (!platform.chooseShelfDirectory) {
      return;
    }
    addShelfError.value = '';
    try {
      const dir = await platform.chooseShelfDirectory();
      if (dir) {
        newShelfDirectory.value = dir;
      }
    } catch (err) {
      addShelfError.value = err instanceof Error ? err.message : t('settings.shelves.addShelfFailed');
    }
  }

  function addShelfFailure(err: unknown): string {
    if (!(err instanceof Error)) return t('settings.shelves.addShelfFailed');
    if (err.message.includes(SHELF_FOLDER_NOT_FOUND)) {
      return t('settings.shelves.addShelfFolderNotFound');
    }
    if (err.message.includes(SHELF_FOLDER_LOCKED)) {
      return t('settings.shelves.addShelfFolderLocked');
    }
    const listedID = SHELF_FOLDER_LISTED.exec(err.message)?.[1];
    if (listedID) {
      const name = shelves.value.find((shelf) => shelf.id === listedID)?.name ?? listedID;
      return t('settings.shelves.addShelfFolderListed', { name });
    }
    return err.message;
  }

  async function onSubmitAddShelf(): Promise<void> {
    const name = newShelfName.value.trim();
    const dir = newShelfEffectiveDirectory.value;
    if (!canSubmitAddShelf.value) {
      return;
    }

    addingShelf.value = true;
    addShelfError.value = '';

    try {
      const platform = getPlatformCapabilities();
      if (newShelfLocationMode.value === 'qr') {
        const results = await platform.shelves!.importLANShareQR!(qrText.value);
        qrText.value = '';
        qrShelves.value = [];
        qrResults.value = results;
        notifyImportFinished(
          'shelves',
          results.filter((r) => r.status === 'added').length,
          results.filter((r) => !['added', 'updated', 'exists'].includes(r.status)).length
        );
        const updatedURLs = results.filter((r) => r.status === 'updated').map((r) => r.url);
        await reloadReconnected(
          shelves.value.filter((shelf) => updatedURLs.includes(shelf.url)).map((shelf) => shelf.id)
        );
        return;
      }
      if (newShelfLocationMode.value === 'remote') {
        await addRemoteShelf(name);
        return;
      }
      await addShelfAndSelect({
        name,
        libRoot: dir,
        scanInterval: '',
        bookCheckInterval: '',
        readOnly: newShelfLocationMode.value === 'existing' && newShelfReadOnly.value,
        createLibRoot: newShelfLocationMode.value === 'new'
      });
    } catch (err) {
      addShelfError.value = addShelfFailure(err);
    } finally {
      addingShelf.value = false;
    }
  }

  async function addRemoteShelf(name: string): Promise<void> {
    const remote = {
      source: newShelfSourceKind.value,
      url: newShelfSourceURL.value.trim(),
      username: sourceUsername(),
      secret: newShelfSourceSecret.value.trim()
    };
    if (!(await remoteCheck.ensureChecked())) {
      return;
    }
    await addShelfAndSelect({
      name,
      libRoot: '',
      scanInterval: '',
      bookCheckInterval: '',
      readOnly: true,
      createLibRoot: false,
      remote
    });
  }

  function resetModifyShelfForm(): void {
    modifyShelfName.value = '';
    modifyShelfScanInterval.value = '';
    modifyShelfBookCheckInterval.value = '';
    modifyShelfReadOnly.value = false;
    modifyShelfPath.value = '';
    modifyShelfIsVirtual.value = false;
    modifyShelfError.value = '';
  }

  async function requestModifyShelf(shelf: ShelfRef): Promise<void> {
    const platform = getPlatformCapabilities();
    if (!platform.shelves?.getShelfDetails) {
      return;
    }

    shelfOpError.value = '';
    resetModifyShelfForm();

    try {
      const details = await platform.shelves!.getShelfDetails(shelf.id);
      pendingModifyShelf.value = shelf;
      modifyShelfName.value = details.name;
      modifyShelfScanInterval.value = details.scan_interval;
      modifyShelfBookCheckInterval.value = details.book_check_interval;
      modifyShelfReadOnly.value = details.read_only;
      modifyShelfIsVirtual.value = Boolean(details.source);
      modifyShelfPath.value = details.source ? details.url : details.path;
      showModifyShelfModal.value = true;
    } catch (err) {
      shelfOpError.value =
        err instanceof Error ? err.message : t('settings.shelves.modifyShelfFailed');
    }
  }

  function closeModifyShelfModal(): void {
    if (modifyingShelf.value) {
      return;
    }

    showModifyShelfModal.value = false;
    pendingModifyShelf.value = null;
    resetModifyShelfForm();
  }

  async function onSubmitModifyShelf(): Promise<void> {
    const shelf = pendingModifyShelf.value;
    if (!shelf) {
      return;
    }

    const name = modifyShelfName.value.trim();
    const scanInterval = modifyShelfScanInterval.value.trim();
    const bookCheckInterval = modifyShelfBookCheckInterval.value.trim();
    if (!name) {
      return;
    }

    const platform = getPlatformCapabilities();
    if (!platform.shelves?.modifyShelf) {
      return;
    }

    modifyingShelf.value = true;
    modifyShelfError.value = '';

    try {
      await platform.shelves!.modifyShelf({
        shelfID: shelf.id,
        name,
        scanInterval,
        bookCheckInterval,
        readOnly: modifyShelfReadOnly.value
      });
      await fetchShelves();
      showModifyShelfModal.value = false;
      pendingModifyShelf.value = null;
      resetModifyShelfForm();
    } catch (err) {
      modifyShelfError.value = closeShelfFailure(err, t('settings.shelves.modifyShelfFailed'));
    } finally {
      modifyingShelf.value = false;
    }
  }

  return {
    shelves,
    retryShelf,
    retryingShelfIDs,
    shelvesLoading,
    shelvesError,
    fetchShelves,
    reloadReconnected,
    ensureShelvesLoaded,
    shelfOpError,
    removingShelfIDs,
    pendingRemoveShelf,
    shelfRemoveModalError,
    requestRemoveShelf,
    cancelRemoveShelf,
    confirmRemoveShelf,
    qrText,
    qrShelves,
    qrResults,
    previewQR,
    qrStatus,
    showAddShelfModal,
    newShelfName,
    newShelfLocationMode,
    addShelfStep,
    pickShelfLocation,
    backToShelfLocations,
    remoteCheck,
    newShelfDirectory,
    newShelfDirectoryError,
    newShelfReadOnly,
    newShelfSourceKind,
    newShelfSourceURL,
    newShelfSourceUsername,
    newShelfSourceSecret,
    newShelfIDPreview,
    newShelfEffectiveDirectory,
    addingShelf,
    addShelfError,
    canSubmitAddShelf,
    openAddShelfModal,
    closeAddShelfModal,
    onBrowseShelfDirectory,
    onSubmitAddShelf,
    openShelfFolder,
    pendingModifyShelf,
    showModifyShelfModal,
    modifyShelfName,
    modifyShelfScanInterval,
    modifyShelfBookCheckInterval,
    modifyShelfReadOnly,
    modifyShelfPath,
    modifyShelfIsVirtual,
    modifyingShelf,
    modifyShelfError,
    canSubmitModifyShelf,
    requestModifyShelf,
    closeModifyShelfModal,
    onSubmitModifyShelf
  };
}
