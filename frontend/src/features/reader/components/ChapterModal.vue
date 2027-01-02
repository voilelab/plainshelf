<template>
  <BaseDialog :open="open" :title="title ?? t('reader.chapterDialog.title')" @close="emit('close')">
    <DialogFrame
      class="reading-surface"
      :data-reader-theme="theme"
      :title="title ?? t('reader.chapterDialog.title')"
      :close-label="t('reader.chapterDialog.closeLabel')"
      @close="emit('close')"
    >
      <ChapterList
        :sections="sections"
        :current-section-index="currentSectionIndex"
        @select-section="emit('selectSection', $event)"
      />
    </DialogFrame>
  </BaseDialog>
</template>

<script setup lang="ts">
import BaseDialog from '@/components/BaseDialog.vue';
import DialogFrame from '@/components/DialogFrame.vue';
import ChapterList from '@/features/reader/components/ChapterList.vue';
import { useI18n } from '@/i18n';
import type { ChapterListItem } from '@/features/reader/utils/chapterListItem';
import type { ReaderTheme } from '@/features/reader/composables/useReaderSettings';

const { t } = useI18n();

defineProps<{
  open: boolean;
  title?: string;
  sections: ChapterListItem[];
  currentSectionIndex: number;
  theme: ReaderTheme;
}>();

const emit = defineEmits<{
  close: [];
  selectSection: [index: number];
}>();
</script>
