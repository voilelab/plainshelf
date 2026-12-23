<template>
  <div class="pdf-page-canvas">
    <p v-if="failed" class="pdf-page-unavailable" role="status">
      {{ t('reader.comic.unavailable', { page: index + 1 }) }}
    </p>
    <canvas
      v-show="!failed"
      ref="canvas"
      role="img"
      :aria-label="t('reader.comic.page', { page: index + 1 })"
      :style="sizeStyle"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { useI18n } from '@/i18n';
import type { SourcePage } from '@/types/source';
import { comicPageSize, type ComicFit } from '@/features/reader/utils/comicPageSize';
import { renderPdfPage } from '@/features/reader/utils/pdfDocument';

const MAX_CANVAS_PIXELS = 16_000_000;

const props = defineProps<{
  document: PDFDocumentProxy; page: SourcePage; index: number;
  viewport: { width: number; height: number }; fit: ComicFit; zoom: number;
}>();
const emit = defineEmits<{ ready: [] }>();
const { t } = useI18n();
const canvas = ref<HTMLCanvasElement | null>(null);
const failed = ref(false);
const natural = shallowRef({ width: 0, height: 0 });
const cssSize = computed(() =>
  comicPageSize(natural.value, props.viewport, props.fit, props.zoom) ?? natural.value
);
const sizeStyle = computed(() => ({ width: `${cssSize.value.width}px`, height: `${cssSize.value.height}px` }));

let task: ReturnType<typeof renderPdfPage> | null = null;
let generation = 0;
let announced = false;

function announceReady(): void {
  if (announced) return;
  announced = true;
  emit('ready');
}

function pixelRatioFor(size: { width: number; height: number }): number {
  const wanted = window.devicePixelRatio || 1;
  const area = size.width * size.height;
  return area > 0 ? Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / area)) : wanted;
}

async function render(): Promise<void> {
  const current = ++generation;
  task?.cancel();
  task = null;
  try {
    const page = await props.document.getPage(props.index + 1);
    if (current !== generation) return;
    const base = page.getViewport({ scale: 1 });
    natural.value = { width: base.width, height: base.height };
    const size = cssSize.value;
    if (!canvas.value || size.width <= 0) return;
    task = renderPdfPage(page, canvas.value, size, pixelRatioFor(size));
    await task.promise;
    if (current !== generation) return;
    failed.value = false;
  } catch (err) {
    if (current !== generation || (err instanceof Error && err.name === 'RenderingCancelledException')) return;
    failed.value = true;
  }
  announceReady();
}

watch(
  () => [props.document, props.index, props.viewport.width, props.viewport.height, props.fit, props.zoom] as const,
  () => { void render(); },
  { immediate: true, flush: 'post' }
);

onBeforeUnmount(() => {
  generation += 1;
  task?.cancel();
});
</script>

<style scoped>
.pdf-page-canvas {
  display: grid;
  overflow: clip;
  color: var(--comic-text);
}

.pdf-page-canvas > * {
  margin: auto;
}

.pdf-page-canvas canvas {
  display: block;
  user-select: none;
}

.pdf-page-unavailable {
  padding: 24px;
  text-align: center;
}
</style>
