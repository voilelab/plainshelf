// @vitest-environment jsdom
import { nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';
import type { FolderManagement } from '@/layouts/composables/useFolderManagement';
import FolderDialogs from './FolderDialogs.vue';

function closedDialogs() {
  return {
    showCreateFolderModal: ref(false),
    creatingFolder: ref(false),
    createFolderError: ref(''),
    closeCreateFolderModal: vi.fn(),
    onSubmitCreateFolder: vi.fn(),
    pendingRenameFolderPath: ref(''),
    pendingRenameFolderName: ref(''),
    isRenamingPendingFolder: ref(false),
    renameFolderError: ref(''),
    cancelPendingRenameFolder: vi.fn(),
    confirmRenameFolder: vi.fn(),
    pendingDeleteFolderPath: ref(''),
    isDeletingPendingFolder: ref(false),
    deleteFolderError: ref(''),
    cancelPendingDeleteFolder: vi.fn(),
    confirmDeleteFolder: vi.fn(),
    pendingIconFolderPath: ref(''),
    pendingIconFolderName: ref(''),
    pendingFolderIcon: ref(''),
    savingFolderIcon: ref(false),
    folderIconError: ref(''),
    cancelChangeFolderIcon: vi.fn(),
    confirmChangeFolderIcon: vi.fn(),
    pendingNsfwReveal: ref<{ hiddenBooks: number } | null>(null),
    cancelNsfwReveal: vi.fn(),
    confirmNsfwReveal: vi.fn(),
    transferFolderTarget: ref(''),
    transferFolderName: ref(''),
    transferFolderChain: ref(null),
    transferFolderStatus: ref('pending'),
    transferFolderPercentage: ref(0),
    transferFolderError: ref(''),
    transferFolderStarted: ref(false),
    transferFolderRunning: ref(false),
    transferFolderFinished: ref(false),
    cancelTransferFolder: vi.fn(),
    submitTransferFolder: vi.fn()
  };
}

let state: ReturnType<typeof closedDialogs>;

function dialogText(): string[] {
  return [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].map((el) => el.textContent ?? '');
}

async function press(text: string): Promise<void> {
  const button = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (el) => el.textContent?.trim() === text
  );
  if (!button) {
    throw new Error(`no button reading "${text}"`);
  }
  button.click();
  await nextTick();
}

beforeEach(async () => {
  setLocale('en');
  state = closedDialogs();
  mount(FolderDialogs, { props: { folderManagement: state as unknown as FolderManagement } });
  await nextTick();
});

describe('FolderDialogs', () => {
  it('shows nothing while no folder operation is pending', () => {
    expect(dialogText()).toEqual([]);
  });

  it('names the folder to delete and confirms or cancels it', async () => {
    state.pendingDeleteFolderPath.value = 'Fiction/Old';
    await nextTick();
    expect(dialogText()).toHaveLength(1);
    expect(dialogText()[0]).toContain('Fiction/Old');

    await press('Delete');
    expect(state.confirmDeleteFolder).toHaveBeenCalledTimes(1);
    await press('Cancel');
    expect(state.cancelPendingDeleteFolder).toHaveBeenCalledTimes(1);
  });

  it('submits a rename prefilled with the current name', async () => {
    state.pendingRenameFolderName.value = 'Old';
    state.pendingRenameFolderPath.value = 'Fiction/Old';
    await nextTick();
    await nextTick();

    await press('Rename');

    expect(state.confirmRenameFolder).toHaveBeenCalledWith('Old');
  });

  it('shows why creating a folder failed', async () => {
    state.showCreateFolderModal.value = true;
    state.createFolderError.value = 'Disk full';
    await nextTick();

    expect(document.querySelector('.create-folder-error')?.textContent).toBe('Disk full');
  });

  it('opens the icon and transfer dialogs for their own folder', async () => {
    state.pendingIconFolderName.value = 'Poetry';
    state.pendingIconFolderPath.value = 'Poetry';
    await nextTick();
    expect(dialogText()).toHaveLength(1);
    expect(dialogText()[0]).toContain('Poetry');

    state.pendingIconFolderPath.value = '';
    state.transferFolderName.value = 'History';
    state.transferFolderTarget.value = 'History';
    await nextTick();
    expect(dialogText().some((text) => text.includes('History'))).toBe(true);
  });

  it('counts the hidden books a move would reveal', async () => {
    state.pendingNsfwReveal.value = { hiddenBooks: 3 };
    await nextTick();
    expect(dialogText()[0]).toContain('3');

    state.pendingNsfwReveal.value = { hiddenBooks: 0 };
    await nextTick();
    expect(dialogText()[0]).not.toMatch(/\d/);
  });
});
