<template>
  <DeleteModal
    :open="pendingDeleteFolderPath.length > 0"
    :title="t('layout.deleteFolder.title')"
    :item-name="pendingDeleteFolderPath"
    :description="t('layout.deleteFolder.description')"
    :busy="isDeletingPendingFolder"
    :error="deleteFolderError"
    @cancel="cancelPendingDeleteFolder"
    @confirm="confirmDeleteFolder"
  />
  <RenameFolderModal
    :open="pendingRenameFolderPath.length > 0"
    :current-name="pendingRenameFolderName"
    :busy="isRenamingPendingFolder"
    :error="renameFolderError"
    @cancel="cancelPendingRenameFolder"
    @submit="confirmRenameFolder"
  />
  <ConfirmModal
    :open="pendingNsfwReveal !== null"
    :title="t('layout.folderReveal.title')"
    :confirm-text="t('layout.folderReveal.confirm')"
    variant="danger"
    @cancel="cancelNsfwReveal"
    @confirm="confirmNsfwReveal"
  >
    <p>
      {{
        pendingNsfwReveal && pendingNsfwReveal.hiddenBooks > 0
          ? t('layout.folderReveal.bookCount', { count: pendingNsfwReveal.hiddenBooks })
          : t('layout.folderReveal.folderOnly')
      }}
    </p>
    <p>{{ t('layout.folderReveal.note') }}</p>
  </ConfirmModal>
  <FolderIconModal
    :open="pendingIconFolderPath.length > 0"
    :folder-name="pendingIconFolderName"
    :current-icon="pendingFolderIcon"
    :busy="savingFolderIcon"
    :error="folderIconError"
    @cancel="cancelChangeFolderIcon"
    @submit="confirmChangeFolderIcon"
  />
  <CreateFolderModal
    :open="showCreateFolderModal"
    :busy="creatingFolder"
    :error="createFolderError"
    @cancel="closeCreateFolderModal"
    @submit="onSubmitCreateFolder"
  />
  <TransferFolderModal
    :open="transferFolderTarget.length > 0"
    :folder-name="transferFolderName"
    :busy="transferFolderRunning"
    :started="transferFolderStarted"
    :finished="transferFolderFinished"
    :status="transferFolderStatus"
    :percentage="transferFolderPercentage"
    :chain="transferFolderChain"
    :error="transferFolderError"
    @close="cancelTransferFolder"
    @submit="submitTransferFolder"
  />
</template>

<script setup lang="ts">
import ConfirmModal from '@/components/ConfirmModal.vue';
import CreateFolderModal from '@/components/CreateFolderModal.vue';
import DeleteModal from '@/components/DeleteModal.vue';
import FolderIconModal from '@/components/FolderIconModal.vue';
import RenameFolderModal from '@/components/RenameFolderModal.vue';
import TransferFolderModal from '@/components/TransferFolderModal.vue';
import { useI18n } from '@/i18n';
import type { FolderManagement } from '@/layouts/composables/useFolderManagement';

const props = defineProps<{ folderManagement: FolderManagement }>();

const { t } = useI18n();
const {
  showCreateFolderModal,
  creatingFolder,
  createFolderError,
  closeCreateFolderModal,
  onSubmitCreateFolder,
  pendingRenameFolderPath,
  pendingRenameFolderName,
  isRenamingPendingFolder,
  renameFolderError,
  cancelPendingRenameFolder,
  confirmRenameFolder,
  pendingDeleteFolderPath,
  isDeletingPendingFolder,
  deleteFolderError,
  cancelPendingDeleteFolder,
  confirmDeleteFolder,
  pendingIconFolderPath,
  pendingIconFolderName,
  pendingFolderIcon,
  savingFolderIcon,
  folderIconError,
  cancelChangeFolderIcon,
  confirmChangeFolderIcon,
  pendingNsfwReveal,
  cancelNsfwReveal,
  confirmNsfwReveal,
  transferFolderTarget,
  transferFolderName,
  transferFolderChain,
  transferFolderStatus,
  transferFolderPercentage,
  transferFolderError,
  transferFolderStarted,
  transferFolderRunning,
  transferFolderFinished,
  cancelTransferFolder,
  submitTransferFolder
} = props.folderManagement;
</script>
