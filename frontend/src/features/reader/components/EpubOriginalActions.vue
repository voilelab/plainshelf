<template>
  <TooltipProvider :delay-duration="300">
    <ToolbarRoot as="div" class="reader-actions" :aria-label="t('reader.actionsLabel')">
      <ReaderActionButton :label="t('reader.epubOriginal.contents')" :disabled="!hasContents" @click="emit('openContents')">
        <Icon name="menu" />
      </ReaderActionButton>
      <ReaderActionButton :label="t('reader.search.open')" :disabled="!canSearch" @click="emit('openSearch')">
        <Icon name="search" />
      </ReaderActionButton>
      <ReaderActionButton :label="t('reader.showBookDetail')" @click="emit('openBookDetail')">
        <Icon name="info" />
      </ReaderActionButton>
      <ReaderActionButton
        :label="downloading ? t('fileDownload.busy') : t('reader.epubOriginal.download')"
        :disabled="downloading"
        @click="emit('download')"
      >
        <Icon name="downloads" />
      </ReaderActionButton>
    </ToolbarRoot>
  </TooltipProvider>
</template>

<script setup lang="ts">
import { ToolbarRoot, TooltipProvider } from 'reka-ui';
import Icon from '@/components/Icon.vue';
import ReaderActionButton from '@/features/reader/components/ReaderActionButton.vue';
import { useI18n } from '@/i18n';

defineProps<{ hasContents: boolean; canSearch: boolean; downloading: boolean }>();

const emit = defineEmits<{ openContents: []; openSearch: []; openBookDetail: []; download: [] }>();

const { t } = useI18n();
</script>

<style scoped src="../styles/reader-layout.css"></style>
