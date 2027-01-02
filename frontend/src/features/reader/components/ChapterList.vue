<template>
  <div class="chapter-modal-list">
    <button
      v-for="section in sections"
      :key="section.index"
      ref="items"
      class="chapter-modal-item"
      :class="{ active: section.index === currentSectionIndex }"
      :style="section.depth ? { marginInlineStart: `${Math.min(section.depth, MAX_INDENT_DEPTH) * INDENT_PX}px` } : undefined"
      :aria-current="section.index === currentSectionIndex ? 'true' : undefined"
      :disabled="section.disabled"
      type="button"
      @click="emit('selectSection', section.index)"
    >
      <span class="chapter-modal-item-index">{{ section.label ?? `${section.index + 1} / ${sections.length}` }}</span>
      <span class="chapter-modal-item-title">{{ section.title }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue';
import type { ChapterListItem } from '@/features/reader/utils/chapterListItem';

const INDENT_PX = 18;
const MAX_INDENT_DEPTH = 5;

const props = defineProps<{
  sections: ChapterListItem[];
  currentSectionIndex: number;
}>();

const emit = defineEmits<{
  selectSection: [index: number];
}>();

const items = useTemplateRef<HTMLElement[]>('items');

onMounted(() => {
  const item = items.value?.[props.sections.findIndex(({ index }) => index === props.currentSectionIndex)];
  const scroller = item?.closest<HTMLElement>('[data-dialog-body]');
  if (!item || !scroller) return;
  scroller.scrollTop = item.offsetTop - scroller.offsetTop - (scroller.clientHeight - item.offsetHeight) / 2;
});
</script>

<style scoped src="../styles/reader-modal.css"></style>
