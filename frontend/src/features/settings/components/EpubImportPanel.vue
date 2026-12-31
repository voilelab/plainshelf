<template>
  <section class="panel settings-group">
    <h3>{{ t('settings.epubImport.title') }}</h3>
    <p class="setting-description">{{ t('settings.epubImport.description') }}</p>

    <div v-for="row in fixedFormats" :key="row.format" class="setting-item" :data-format="row.format">
      <div>
        <div class="setting-label">{{ row.label }}</div>
        <p class="setting-description">{{ row.outcome }}</p>
      </div>
    </div>

    <label class="setting-item" data-format="epub">
      <div>
        <div class="setting-label">{{ t('settings.epubImport.presetLabel') }}</div>
        <p class="setting-description">{{ t('settings.epubImport.presetHelp') }}</p>
      </div>
      <SelectRoot :model-value="preset" :disabled="disabled" @update:model-value="onPresetSelect">
        <SelectTrigger class="setting-select select-trigger">
          <SelectValue>{{ currentPresetLabel }}</SelectValue>
        </SelectTrigger>
        <SelectPortal>
          <SelectContent class="reka-menu" position="popper" align="end" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
            <SelectViewport>
              <SelectItem class="reka-menu-item" value="markdown">
                <SelectItemText>{{ t('settings.epubImport.presetMarkdown') }}</SelectItemText>
              </SelectItem>
              <SelectItem class="reka-menu-item" value="plain">
                <SelectItemText>{{ t('settings.epubImport.presetPlain') }}</SelectItemText>
              </SelectItem>
              <SelectItem class="reka-menu-item" value="images">
                <SelectItemText>{{ t('settings.epubImport.presetImages') }}</SelectItemText>
              </SelectItem>
            </SelectViewport>
          </SelectContent>
        </SelectPortal>
      </SelectRoot>
    </label>

    <label class="setting-item" :for="switchId">
      <div>
        <span :id="labelId" class="setting-label">
          {{ t('settings.epubImport.includeDescriptionLabel') }}
        </span>
        <p :id="descriptionId" class="setting-description">
          {{ t('settings.epubImport.includeDescriptionHelp') }}
        </p>
      </div>
      <BaseSwitch
        :id="switchId"
        :model-value="includeDescription"
        :disabled="disabled"
        :aria-labelledby="labelId"
        :aria-describedby="descriptionId"
        @update:model-value="emit('update:includeDescription', $event)"
      />
    </label>

    <p v-if="error" class="error">{{ error }}</p>

    <div class="split-config-actions">
      <button class="button primary" type="button" :disabled="disabled" @click="emit('save')">
        {{ saving ? t('settings.epubImport.saving') : t('settings.epubImport.save') }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue';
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
import BaseSwitch from '@/components/BaseSwitch.vue';
import type { EpubImportPreset } from '@/types/book';
import { useI18n } from '@/i18n';
import { SELECT_SAFE_AREA_PADDING } from '@/utils/safeArea';

const props = defineProps<{
  preset: EpubImportPreset;
  includeDescription: boolean;
  error: string;
  disabled: boolean;
  saving: boolean;
}>();

const emit = defineEmits<{
  'update:preset': [preset: EpubImportPreset];
  'update:includeDescription': [value: boolean];
  save: [];
}>();

const { t } = useI18n();

// Reka UI 2.10.5 SelectItemText registers textContent on mount without refreshing the registry when locale text changes.
const currentPresetLabel = computed(() => {
  if (props.preset === 'plain') return t('settings.epubImport.presetPlain');
  if (props.preset === 'images') return t('settings.epubImport.presetImages');
  return t('settings.epubImport.presetMarkdown');
});

const fixedFormats = computed(() => [
  { format: 'text', label: t('settings.epubImport.formats.text'), outcome: t('settings.epubImport.formats.textOutcome') },
  { format: 'pdf', label: 'PDF', outcome: t('settings.epubImport.formats.pdfOutcome') },
  { format: 'cbz', label: 'CBZ', outcome: t('settings.epubImport.formats.cbzOutcome') },
  { format: 'file', label: t('settings.epubImport.formats.file'), outcome: t('settings.epubImport.formats.fileOutcome') }
]);

function onPresetSelect(value: AcceptableValue): void {
  if (value === 'markdown' || value === 'plain' || value === 'images') {
    emit('update:preset', value);
  }
}

const switchId = `epub-include-description-${useId()}`;
const labelId = `epub-include-description-label-${useId()}`;
const descriptionId = `epub-include-description-help-${useId()}`;
</script>

<style scoped src="../styles/settings-form.css"></style>
