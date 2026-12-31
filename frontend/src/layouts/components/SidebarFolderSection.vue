<template>
  <SidebarFoldableSection section="folders" :collapsed="collapsed" @toggle="emit('toggle')">
    <template #action>
      <button
        v-if="!readOnly"
        type="button"
        class="sidebar-section-add"
        :aria-label="t('layout.createFolder.add')"
        :title="t('layout.createFolder.add')"
        @click="openCreateFolderModal('/')"
      >
        <Icon name="plus" />
      </button>
    </template>

    <div v-if="foldersLoading" class="sidebar-status">{{ t('layout.createFolder.loadingFolders') }}</div>
    <div v-else-if="foldersError" class="sidebar-status sidebar-error sidebar-folder-error" role="alert">
      <p>{{ foldersError }}</p>
      <button type="button" class="button" @click="fetchFolders">{{ t('common.retry') }}</button>
    </div>
    <FolderTree
      v-show="!foldersLoading && !foldersError"
      :nodes="folderTree"
      :selected="currentFolder"
      :deleting-map="deletingFolderMap"
      :read-only="readOnly"
      :can-open-folder="canOpenFolder"
      :can-transfer-folder="canTransferFolder"
      :folder-meta="folderMeta"
      :saving-order="savingFolderOrder"
      :order-error="folderOrderError"
      @select="onSelectFolder"
      @create-folder="openCreateFolderModal"
      @move-book="onMoveBook"
      @delete-folder="requestDeleteFolder"
      @rename-folder="requestRenameFolder"
      @open-folder="onOpenFolder"
      @transfer-folder="requestTransferFolder"
      @move-folder="onMoveFolder"
      @reorder-folder="onReorderFolder"
      @change-icon="requestChangeFolderIcon"
    />
    <p v-if="moveBookError" class="sidebar-error" role="alert">
      {{ moveBookError }}
    </p>
    <p v-if="deleteFolderError && !pendingDeleteFolderPath" class="sidebar-error sidebar-error-pre" role="alert">
      {{ deleteFolderError }}
    </p>
    <p v-if="folderOperationError" class="sidebar-error sidebar-error-pre" role="alert">
      {{ folderOperationError }}
    </p>
  </SidebarFoldableSection>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';
import FolderTree from '@/components/FolderTree.vue';
import { useFolderStore } from '@/composables/useFolderStore';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useI18n } from '@/i18n';
import SidebarFoldableSection from '@/layouts/components/SidebarFoldableSection.vue';
import type { FolderManagement } from '@/layouts/composables/useFolderManagement';

const props = defineProps<{
  collapsed: boolean;
  folderManagement: FolderManagement;
}>();
const emit = defineEmits<{ toggle: [] }>();

const { t } = useI18n();
const { loading: foldersLoading, error: foldersError, fetchFolders } = useFolderStore();
const { writesEnabled } = useWriteAccess();
const readOnly = computed(() => !writesEnabled.value);
const {
  moveBookError,
  deleteFolderError,
  folderOperationError,
  pendingDeleteFolderPath,
  deletingFolderMap,
  folderMeta,
  currentFolder,
  folderTree,
  canOpenFolder,
  canTransferFolder,
  onSelectFolder,
  openCreateFolderModal,
  onMoveBook,
  onMoveFolder,
  savingFolderOrder,
  folderOrderError,
  onReorderFolder,
  onOpenFolder,
  requestRenameFolder,
  requestDeleteFolder,
  requestTransferFolder,
  requestChangeFolderIcon
} = props.folderManagement;
</script>

<style scoped>
.sidebar-section-add {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: 6px;
  color: var(--sidebar-muted);
  cursor: pointer;
  display: inline-flex;
  flex: 0 0 auto;
  height: 28px;
  justify-content: center;
  margin-right: 4px;
  padding: 0;
  width: 28px;
}

.sidebar-section-add svg {
  height: 17px;
  width: 17px;
}

.sidebar-section-add:hover {
  background: var(--sidebar-hover-bg);
}

.sidebar-section-add:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

@media (pointer: coarse) {
  .sidebar-section-add {
    height: 40px;
    width: 40px;
  }
}

.sidebar-folder-error {
  display: grid;
  gap: 8px;
  margin: 4px 8px;
}

.sidebar-folder-error p {
  margin: 0;
}

.sidebar-folder-error .button {
  justify-self: start;
}

.sidebar-error {
  color: var(--danger-text);
  font-size: 12px;
  line-height: 1.4;
  margin: 8px 8px 0;
}

.sidebar-error-pre {
  white-space: pre-line;
}

.sidebar-status {
  color: var(--text-subtle);
  font-size: 12px;
  line-height: 1.4;
  margin: 2px 8px 0;
}
</style>
