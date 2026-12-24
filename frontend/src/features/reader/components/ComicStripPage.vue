<template>
  <div class="comic-strip-page">
    <p v-if="page.missing || failed" class="comic-strip-placeholder" role="status">
      {{ t('reader.comic.unavailable', { page: index + 1 }) }}
    </p>
    <img
      v-else-if="src"
      :src="src"
      :alt="t('reader.comic.page', { page: index + 1 })"
      draggable="false"
      @load="onLoad"
      @error="handleError"
    />
    <p v-else class="comic-strip-placeholder">{{ t('reader.loadingContent') }}</p>
  </div>
</template>

<script setup lang="ts">
import { useAssetSrc } from '@/composables/useAssetSrc';
import { useI18n } from '@/i18n';
import type { SourcePage } from '@/types/source';

const props = defineProps<{ bookId: string; sourceId: string; page: SourcePage; index: number }>();
const emit = defineEmits<{ ratio: [heightPerWidth: number] }>();
const { t } = useI18n();
const { src, failed, handleError } = useAssetSrc(
  () => props.bookId,
  () => props.sourceId,
  () => props.page.missing ? '' : props.page.name
);
function onLoad(event: Event): void {
  const { naturalWidth, naturalHeight } = event.target as HTMLImageElement;
  if (naturalWidth > 0 && naturalHeight > 0) emit('ratio', naturalHeight / naturalWidth);
}
</script>

<style scoped>
.comic-strip-page {
  position: absolute;
  left: 0;
  width: 100%;
  display: grid;
  overflow: clip;
}
.comic-strip-page img {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  user-select: none;
}
.comic-strip-placeholder {
  position: sticky;
  top: 0;
  align-self: start;
  margin: 0;
  padding: 24px;
  text-align: center;
}
</style>
