<template>
  <section class="panel settings-group">
    <h3>{{ t('settings.pdfOpen.title') }}</h3>
    <label class="setting-item">
      <div>
        <div class="setting-label">{{ t('settings.pdfOpen.label') }}</div>
        <p class="setting-description">{{ t(alwaysOpensCopy ? 'settings.pdfOpen.copyDescription' : 'settings.pdfOpen.description') }}</p>
      </div>
      <SelectRoot :model-value="pdfOpenMode" @update:model-value="onSelect">
        <SelectTrigger class="setting-select select-trigger">
          <SelectValue>{{ currentLabel }}</SelectValue>
        </SelectTrigger>
        <SelectPortal>
          <SelectContent class="reka-menu" position="popper" align="end" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
            <SelectViewport>
              <SelectItem class="reka-menu-item" value="built-in">
                <SelectItemText>{{ t('settings.pdfOpen.builtIn') }}</SelectItemText>
              </SelectItem>
              <SelectItem class="reka-menu-item" value="default-app">
                <SelectItemText>{{ t('settings.pdfOpen.defaultApp') }}</SelectItemText>
              </SelectItem>
            </SelectViewport>
          </SelectContent>
        </SelectPortal>
      </SelectRoot>
    </label>
  </section>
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
import { useExternalOpen } from '@/composables/useExternalOpen';
import { usePdfOpenPreference, type PdfOpenMode } from '@/composables/usePdfOpenPreference';
import { useI18n } from '@/i18n';
import { SELECT_SAFE_AREA_PADDING } from '@/utils/safeArea';

const { t } = useI18n();
const { alwaysOpensCopy } = useExternalOpen();
const { pdfOpenMode, setPdfOpenMode } = usePdfOpenPreference();

// Reka UI 2.10.5 SelectItemText registers textContent on mount without refreshing the registry when locale text changes.
const currentLabel = computed(() =>
  pdfOpenMode.value === 'default-app'
    ? t('settings.pdfOpen.defaultApp')
    : t('settings.pdfOpen.builtIn')
);

function onSelect(value: AcceptableValue): void {
  if (typeof value === 'string') {
    setPdfOpenMode(value as PdfOpenMode);
  }
}
</script>

<style scoped src="../styles/settings-form.css"></style>
