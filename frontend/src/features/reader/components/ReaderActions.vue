<template>
  <TooltipProvider :delay-duration="300">
    <ToolbarRoot
      as="div"
      class="reader-actions"
      :aria-label="t('reader.actionsLabel')"
    >
      <ReaderActionButton
        class="reader-font-button"
        :label="t('reader.decreaseFontSize')"
        :disabled="isAtMinFontSize"
        @click="emit('decreaseFontSize')"
      >
        A−
      </ReaderActionButton>
      <ReaderActionButton
        class="reader-font-button"
        :label="t('reader.increaseFontSize')"
        :disabled="isAtMaxFontSize"
        @click="emit('increaseFontSize')"
      >
        A+
      </ReaderActionButton>
      <ReaderActionButton class="reader-font-button" :label="t('reader.chooseFont')" @click="emit('openFontModal')">
        Aa
      </ReaderActionButton>
      <ReaderActionButton :label="t('reader.showChapters')" :disabled="!hasSections" @click="emit('openChapterModal')">
        <Icon name="menu" />
      </ReaderActionButton>
      <ReaderActionButton :label="t('reader.search.open')" :disabled="!hasSections" @click="emit('openSearch')">
        <Icon name="search" />
      </ReaderActionButton>
      <ReaderActionButton v-if="showBookDetail" :label="t('reader.showBookDetail')" @click="emit('openBookDetail')">
        <Icon name="info" />
      </ReaderActionButton>
    </ToolbarRoot>
  </TooltipProvider>
</template>

<script setup lang="ts">
import { ToolbarRoot, TooltipProvider } from 'reka-ui';
import Icon from '@/components/Icon.vue';
import ReaderActionButton from '@/features/reader/components/ReaderActionButton.vue';
import { useI18n } from '@/i18n';

defineProps<{
  isAtMinFontSize: boolean;
  isAtMaxFontSize: boolean;
  hasSections: boolean;
  showBookDetail: boolean;
}>();

const emit = defineEmits<{
  decreaseFontSize: [];
  increaseFontSize: [];
  openFontModal: [];
  openChapterModal: [];
  openSearch: [];
  openBookDetail: [];
}>();

const { t } = useI18n();
</script>

<style scoped src="../styles/reader-layout.css"></style>
