<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger
      class="button download-trigger"
      :class="{ primary }"
      type="button"
      :disabled="downloading"
      data-testid="book-download"
    >
      {{ downloading ? t('fileDownload.busy') : downloadLabel }}
      <span aria-hidden="true">▾</span>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent class="reka-menu" align="start" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
        <DropdownMenuItem v-if="sources.length === 0" class="reka-menu-item" @select="emit('downloadCurrent')">
          {{ t('fileDownload.currentUnlisted') }}
        </DropdownMenuItem>
        <DropdownMenuItem
          v-for="item in items"
          :key="item.id"
          class="reka-menu-item"
          @select="emit('downloadSource', item.id)"
        >
          {{ item.label }}
        </DropdownMenuItem>
        <DropdownMenuItem class="reka-menu-item" @select="emit('downloadPackage')">
          {{ t('fileDownload.wholeBook') }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger
} from 'reka-ui';
import { useDownloadLabel } from '@/composables/useDownloadLabel';
import { useI18n } from '@/i18n';
import { isFileFormat, type SourceMeta } from '@/types/source';
import { sourceFormatLabel, sourceLabel } from '@/utils/sourceLabel';
import { SAFE_AREA_PADDING } from '@/utils/safeArea';

const props = defineProps<{
  sources: SourceMeta[];
  currentSourceId: string;
  downloading: boolean;
  primary?: boolean;
}>();

const emit = defineEmits<{
  (event: 'downloadCurrent'): void;
  (event: 'downloadSource', sourceId: string): void;
  (event: 'downloadPackage'): void;
}>();

const { t } = useI18n();
const { downloadLabel } = useDownloadLabel();

function rank(source: SourceMeta): number {
  if (source.id === props.currentSourceId) return 0;
  return isFileFormat(source.format) ? 1 : 2;
}

function originalName(source: SourceMeta): string {
  const sameFormat = props.sources.filter((other) => rank(other) === 1 && other.format === source.format);
  return sameFormat.length > 1 ? sourceLabel(source, source.id) : sourceFormatLabel(source);
}

function label(source: SourceMeta): string {
  switch (rank(source)) {
    case 0:
      return t('fileDownload.current', { name: sourceFormatLabel(source) });
    case 1:
      return t('fileDownload.original', { name: originalName(source) });
    default:
      return sourceLabel(source, source.id);
  }
}

const items = computed(() =>
  [...props.sources]
    .sort((a, b) => rank(a) - rank(b) || b.created_at.localeCompare(a.created_at))
    .map((source) => ({ id: source.id, label: label(source) }))
);
</script>

<style scoped>
.download-trigger {
  gap: 6px;
}

.download-trigger.primary {
  min-width: 172px;
}

@media (max-width: 768px) {
  .download-trigger.primary {
    grid-column: 1 / -1;
    min-width: 0;
  }
}
</style>
