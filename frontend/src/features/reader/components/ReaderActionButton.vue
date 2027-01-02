<template>
  <TooltipRoot>
    <TooltipTrigger as-child>
      <ToolbarButton class="button reader-icon-button" :aria-label="label" :disabled="disabled" v-bind="$attrs">
        <slot />
      </ToolbarButton>
    </TooltipTrigger>
    <TooltipPortal>
      <TooltipContent class="reka-tooltip" side="bottom" :side-offset="6" :collision-padding="SAFE_AREA_PADDING">
        {{ label }}
      </TooltipContent>
    </TooltipPortal>
  </TooltipRoot>
</template>

<script setup lang="ts">
import { ToolbarButton, TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui';
import { SAFE_AREA_PADDING } from '@/utils/safeArea';

defineOptions({ inheritAttrs: false });

defineProps<{ label: string; disabled?: boolean }>();
</script>

<style scoped src="../styles/reader-layout.css"></style>
