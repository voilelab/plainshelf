<template>
  <SelectRoot :model-value="mode" @update:model-value="onSelect">
    <SelectTrigger class="setting-select select-trigger">
      <SelectValue>{{ currentLabel }}</SelectValue>
    </SelectTrigger>
    <SelectPortal>
      <SelectContent class="reka-menu" position="popper" align="end" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
        <SelectViewport>
          <SelectItem class="reka-menu-item" value="built-in">
            <SelectItemText>{{ builtInLabel }}</SelectItemText>
          </SelectItem>
          <SelectItem class="reka-menu-item" value="default-app">
            <SelectItemText>{{ defaultAppLabel }}</SelectItemText>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
  type AcceptableValue
} from 'reka-ui';
import type { FileOpenMode } from '@/composables/useFileOpenPreferences';
import { SELECT_SAFE_AREA_PADDING } from '@/utils/safeArea';

const props = defineProps<{ mode: FileOpenMode; builtInLabel: string; defaultAppLabel: string }>();
const emit = defineEmits<{ change: [mode: FileOpenMode] }>();

// Reka UI 2.10.5 SelectItemText registers textContent on mount without refreshing the registry when locale text changes.
const currentLabel = computed(() => (props.mode === 'default-app' ? props.defaultAppLabel : props.builtInLabel));

function onSelect(value: AcceptableValue): void {
  if (typeof value === 'string') {
    emit('change', value as FileOpenMode);
  }
}
</script>

<style scoped src="../styles/settings-form.css"></style>
