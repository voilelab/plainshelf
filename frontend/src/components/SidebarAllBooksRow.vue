<template>
  <ContextMenuRoot>
    <ContextMenuTrigger as-child :disabled="readOnly">
      <div
        class="sidebar-nav-item sidebar-all-books"
        :class="{ active, 'sidebar-drop-target': isDropTarget }"
        @dragover.prevent
        @dragenter.prevent="isDropTarget = true"
        @dragleave="onDragLeave"
        @drop.prevent="onDrop"
      >
        <SidebarNavIcon name="library" />
        <button
          type="button"
          class="sidebar-nav-item-label"
          :aria-current="active ? 'page' : undefined"
          @click="emit('select')"
        >
          {{ t('library.allBooks') }}
        </button>
        <span class="sidebar-nav-count">{{ books.length }}</span>
      </div>
    </ContextMenuTrigger>
    <ContextMenuPortal>
      <ContextMenuContent class="reka-menu" :collision-padding="SAFE_AREA_PADDING">
        <ContextMenuItem class="reka-menu-item" @select="emit('create-folder')">
          {{ t('layout.createFolder.add') }}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuPortal,
  ContextMenuRoot,
  ContextMenuTrigger
} from 'reka-ui';
import SidebarNavIcon from '@/components/SidebarNavIcon.vue';
import { useBookStore } from '@/composables/useBookStore';
import { useI18n } from '@/i18n';
import { FOLDER_DRAG_MIME, isDragLeavingElement, readDraggedBookIDs } from '@/utils/sidebarDrop';
import { SAFE_AREA_PADDING } from '@/utils/safeArea';

const props = defineProps<{
  active: boolean;
  readOnly: boolean;
}>();
const emit = defineEmits<{
  select: [];
  'create-folder': [];
  'move-book': [payload: { bookIds: string[]; targetFolder: string; batch: boolean }];
  'move-folder': [payload: { folderPath: string; targetFolder: string }];
}>();

const { t } = useI18n();
const { books } = useBookStore();
const isDropTarget = ref(false);

function onDragLeave(event: DragEvent): void {
  if (isDragLeavingElement(event)) {
    isDropTarget.value = false;
  }
}

function onDrop(event: DragEvent): void {
  isDropTarget.value = false;
  if (props.readOnly) {
    return;
  }

  const dragged = readDraggedBookIDs(event.dataTransfer);
  if (dragged.ids.length > 0) {
    emit('move-book', { bookIds: dragged.ids, targetFolder: '/', batch: dragged.batch });
    return;
  }

  const folderPath = event.dataTransfer?.getData(FOLDER_DRAG_MIME);
  if (folderPath) {
    emit('move-folder', { folderPath, targetFolder: '/' });
  }
}
</script>

<style scoped>
.sidebar-all-books {
  position: relative;
}

.sidebar-all-books .sidebar-nav-item-label::after {
  content: '';
  inset: 0;
  position: absolute;
}
</style>
