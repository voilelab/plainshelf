<template>
  <div
    ref="contentRef"
    class="reader-content"
    :class="{ 'reader-content--paged': paged }"
    tabindex="-1"
    @scroll="onScroll"
  >
    <div ref="textRef" class="reader-text">
      <template v-if="bookFormat === 'md'">
        <ReaderBlockWindow
          v-if="markdownBlocks.length > 0"
          :key="blockWindowResetKey"
          :items="markdownBlocks"
          :estimate="estimateMarkdown"
          :weight="markdownBlockWeight"
        >
          <template #default="{ item }">
            <ReaderSafeHtml
              :html="item.html"
              :images="item.images"
              :book-id="bookId"
              :source-id="sourceId"
            />
          </template>
        </ReaderBlockWindow>
        <p v-else class="reader-text-block">{{ section?.text ?? '' }}</p>
      </template>

      <template v-else>
        <ReaderBlockWindow
          v-if="sectionBlocks.length > 0"
          :key="blockWindowResetKey"
          :items="sectionBlocks"
          :estimate="estimateText"
          :weight="textBlockWeight"
        >
          <template #default="{ item, index }">
            <component
              :is="item.type === 'quote' ? 'blockquote' : 'p'"
              class="reader-text-block"
              :class="{
                'reader-text-quote': item.type === 'quote',
                'reader-text-block--joined': item.spacedAfter === false
              }"
            >
              <template v-if="item.type === 'paragraph' && indentedLines[index]">
                <span
                  v-for="(line, lineIndex) in indentedLines[index]"
                  :key="lineIndex"
                  class="reader-text-line"
                  :class="{ 'reader-text-line--indented': line.indented }"
                >{{ line.text }}</span>
              </template>
              <template v-else>{{ item.text }}</template>
            </component>
          </template>
        </ReaderBlockWindow>
        <p v-else class="reader-text-block">{{ section?.text ?? '' }}</p>
      </template>
    </div>
    <slot name="end" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ReaderSafeHtml from '@/features/reader/components/ReaderSafeHtml.vue';
import ReaderBlockWindow from '@/features/reader/components/ReaderBlockWindow.vue';
import { renderMarkdownBlocks } from '@/utils/renderMarkdownBlocks';
import { parseReaderBlocks } from '@/features/reader/utils/parseReaderBlocks';
import {
  estimateMarkdownBlockHeight,
  estimateTextBlockHeight,
  markdownBlockWeight,
  textBlockWeight
} from '@/features/reader/utils/estimateBlockHeight';
import { indentTextBlocks } from '@/features/reader/utils/firstLineIndent';
import { clearCutLineClip, clipCutLine } from '@/features/reader/utils/screenPage';
import { readerSpacing, useReaderTypography } from '@/features/reader/composables/useReaderTypography';
import type { ReaderTextBlock } from '@/features/reader/utils/parseReaderBlocks';
import type { ReaderMarkdownBlock } from '@/utils/renderMarkdownBlocks';
import type { ReaderSection } from '@/types/book';

const props = defineProps<{
  bookId: string;
  sourceId: string;
  bookFormat: string;
  section: ReaderSection | null;
  paged?: boolean;
}>();

const emit = defineEmits<{
  scroll: [];
  ready: [element: HTMLDivElement | null];
}>();

const contentRef = ref<HTMLDivElement | null>(null);
const textRef = ref<HTMLDivElement | null>(null);
let pageClipObserver: ResizeObserver | null = null;
const sectionBlocks = computed(() => parseReaderBlocks(props.section?.text ?? ''));
const { typography } = useReaderTypography();
const indentedLines = computed(() =>
  typography.value.firstLineIndent === 'none' ? [] : indentTextBlocks(sectionBlocks.value)
);
const spacing = computed(() => readerSpacing(typography.value));
const estimateText = computed(() => {
  const current = spacing.value;
  return (block: ReaderTextBlock) => estimateTextBlockHeight(block, current);
});
const estimateMarkdown = computed(() => {
  const current = spacing.value;
  return (block: ReaderMarkdownBlock) => estimateMarkdownBlockHeight(block, current);
});
const markdownBlocks = computed(() => renderMarkdownBlocks(props.section?.text ?? ''));

const blockWindowResetKey = computed(() => `${props.bookId}::${props.sourceId}::${props.section?.index ?? 0}`);

function onScroll(): void {
  if (props.paged && contentRef.value) clipCutLine(contentRef.value);
  emit('scroll');
}

function stopPageClip(): void {
  pageClipObserver?.disconnect();
  pageClipObserver = null;
}

watch(() => props.paged, async (paged) => {
  await nextTick();
  const el = contentRef.value;
  stopPageClip();
  if (!el) return;
  if (!paged) {
    clearCutLineClip(el);
    return;
  }
  clipCutLine(el);
  if (typeof ResizeObserver === 'undefined' || !textRef.value) return;
  pageClipObserver = new ResizeObserver(() => clipCutLine(el));
  pageClipObserver.observe(textRef.value);
  pageClipObserver.observe(el);
}, { immediate: true });

onMounted(() => emit('ready', contentRef.value));
onBeforeUnmount(() => {
  stopPageClip();
  emit('ready', null);
});
</script>

<style scoped src="../styles/reader-content.css"></style>
