<template>
  <ContextMenuRoot>
    <ContextMenuTrigger as-child :disabled="disabled">
      <slot />
    </ContextMenuTrigger>
    <ContextMenuPortal>
      <ContextMenuContent class="reka-menu" :collision-padding="SAFE_AREA_PADDING">
        <template v-if="selectedIds.has(bookId) && selectedIds.size > 1">
          <ContextMenuItem class="reka-menu-item" @select="emit('batch-move')">
            {{ t('bookCollection.selection.move') }}
          </ContextMenuItem>
          <ContextMenuItem class="reka-menu-item danger" @select="emit('batch-delete')">
            {{ t('bookCollection.selection.trash') }}
          </ContextMenuItem>
        </template>
        <template v-else>
          <ContextMenuItem v-if="isReadableFormat(format)" class="reka-menu-item" @select="emit('read', bookId)">
            {{ t('bookCollection.contextMenu.read') }}
          </ContextMenuItem>
          <ContextMenuItem class="reka-menu-item" @select="emit('activate', { id: bookId, metaKey: false, ctrlKey: false, shiftKey: false })">
            {{ t('bookCollection.contextMenu.openDetail') }}
          </ContextMenuItem>
          <ContextMenuItem
            v-if="canOpenBookFolder"
            class="reka-menu-item"
            @select="emit('open-book-folder', bookId)"
          >
            {{ t('bookCollection.contextMenu.openBookFolder') }}
          </ContextMenuItem>
          <ContextMenuItem class="reka-menu-item" @select="emit('download', bookId)">
            {{ t('bookCollection.contextMenu.download') }}
          </ContextMenuItem>
          <ContextMenuItem
            v-if="!readOnly"
            class="reka-menu-item"
            @select="emit('edit', bookId)"
          >
            {{ t('bookCollection.contextMenu.edit') }}
          </ContextMenuItem>
          <ContextMenuItem
            v-if="!readOnly"
            class="reka-menu-item danger"
            @select="emit('delete', bookId)"
          >
            {{ t('bookCollection.contextMenu.delete') }}
          </ContextMenuItem>
        </template>
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>
</template>

<script setup lang="ts">
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuPortal,
  ContextMenuRoot,
  ContextMenuTrigger
} from 'reka-ui';
import type { BookActivation } from '@/types/bookSelection';
import { isReadableFormat } from '@/types/source';
import { useI18n } from '@/i18n';
import { SAFE_AREA_PADDING } from '@/utils/safeArea';

defineProps<{
  bookId: string;
  format?: string;
  selectedIds: ReadonlySet<string>;
  canOpenBookFolder: boolean;
  readOnly: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (event: 'activate', payload: BookActivation): void;
  (event: 'batch-move'): void;
  (event: 'batch-delete'): void;
  (event: 'edit', id: string): void;
  (event: 'read', id: string): void;
  (event: 'open-book-folder', id: string): void;
  (event: 'download', id: string): void;
  (event: 'delete', id: string): void;
}>();

const { t } = useI18n();
</script>
