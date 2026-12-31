<template>
  <TooltipProvider :delay-duration="300">
    <ToolbarRoot
      as="div"
      class="reader-actions"
      :aria-label="t('reader.actionsLabel')"
    >
      <TooltipRoot>
        <TooltipTrigger as-child>
          <ToolbarButton
            class="button reader-icon-button reader-font-button"
            :aria-label="t('reader.decreaseFontSize')"
            :disabled="isAtMinFontSize"
            @click="emit('decreaseFontSize')"
          >
            A−
          </ToolbarButton>
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent class="reka-tooltip" side="bottom" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
            {{ t('reader.decreaseFontSize') }}
          </TooltipContent>
        </TooltipPortal>
      </TooltipRoot>

      <TooltipRoot>
        <TooltipTrigger as-child>
          <ToolbarButton
            class="button reader-icon-button reader-font-button"
            :aria-label="t('reader.increaseFontSize')"
            :disabled="isAtMaxFontSize"
            @click="emit('increaseFontSize')"
          >
            A+
          </ToolbarButton>
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent class="reka-tooltip" side="bottom" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
            {{ t('reader.increaseFontSize') }}
          </TooltipContent>
        </TooltipPortal>
      </TooltipRoot>

      <TooltipRoot>
        <TooltipTrigger as-child>
          <ToolbarButton
            class="button reader-icon-button reader-font-button"
            :aria-label="t('reader.chooseFont')"
            @click="emit('openFontModal')"
          >
            Aa
          </ToolbarButton>
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent class="reka-tooltip" side="bottom" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
            {{ t('reader.chooseFont') }}
          </TooltipContent>
        </TooltipPortal>
      </TooltipRoot>

      <TooltipRoot>
        <TooltipTrigger as-child>
          <ToolbarButton
            class="button reader-icon-button"
            :aria-label="t('reader.showChapters')"
            :disabled="!hasSections"
            @click="emit('openChapterModal')"
          >
            <Icon name="menu" />
          </ToolbarButton>
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent class="reka-tooltip" side="bottom" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
            {{ t('reader.showChapters') }}
          </TooltipContent>
        </TooltipPortal>
      </TooltipRoot>

      <TooltipRoot>
        <TooltipTrigger as-child>
          <ToolbarButton
            class="button reader-icon-button"
            :aria-label="t('reader.search.open')"
            :disabled="!hasSections"
            @click="emit('openSearch')"
          >
            <Icon name="search" />
          </ToolbarButton>
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent class="reka-tooltip" side="bottom" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
            {{ t('reader.search.open') }}
          </TooltipContent>
        </TooltipPortal>
      </TooltipRoot>

      <TooltipRoot v-if="showBookDetail">
        <TooltipTrigger as-child>
          <ToolbarButton
            class="button reader-icon-button"
            :aria-label="t('reader.showBookDetail')"
            @click="emit('openBookDetail')"
          >
            <Icon name="info" />
          </ToolbarButton>
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent class="reka-tooltip" side="bottom" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
            {{ t('reader.showBookDetail') }}
          </TooltipContent>
        </TooltipPortal>
      </TooltipRoot>

    </ToolbarRoot>
  </TooltipProvider>
</template>

<script setup lang="ts">
import {
  ToolbarButton,
  ToolbarRoot,
  TooltipContent,
  TooltipPortal,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger
} from 'reka-ui';
import Icon from '@/components/Icon.vue';
import { useI18n } from '@/i18n';
import { SAFE_AREA_PADDING } from '@/utils/safeArea';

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
