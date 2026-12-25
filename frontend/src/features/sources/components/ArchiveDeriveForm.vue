<template>
  <form class="archive-derive" data-testid="archive-derive" @submit.prevent="submit">
    <label v-if="format !== 'cbz'" class="archive-derive-field">
      <span>{{ t('sources.derive.presetLabel') }}</span>
      <select v-model="preset" class="input" :disabled="busy">
        <option value="markdown">{{ t('sources.derive.presetMarkdown') }}</option>
        <option value="plain">{{ t('sources.derive.presetPlain') }}</option>
        <option v-if="format === 'epub'" value="images">{{ t('sources.derive.presetImages') }}</option>
      </select>
    </label>
    <label v-if="format !== 'cbz' && preset !== 'images'" class="archive-derive-option">
      <input v-model="includeDescription" type="checkbox" :disabled="busy">
      {{ t('sources.derive.includeDescription') }}
    </label>
    <label class="archive-derive-option">
      <input v-model="setCurrent" type="checkbox" :disabled="busy">
      {{ t('sources.derive.setCurrent') }}
    </label>
    <div>
      <button class="button primary" type="submit" :disabled="busy">
        {{ busy ? t('sources.derive.busy') : format === 'cbz' ? t('sources.derive.splitPages') : t('sources.derive.convert') }}
      </button>
    </div>
    <p v-if="error" class="archive-derive-error" role="alert">{{ error }}</p>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from '@/i18n';
import type { EpubImportPreset } from '@/types/book';
import type { DerivableFormat, DeriveSourceOptions } from '@/types/source';

const props = defineProps<{
  format: DerivableFormat;
  busy: boolean;
  error: string;
}>();

const emit = defineEmits<{
  derive: [options: DeriveSourceOptions];
}>();

const { t } = useI18n();

const preset = ref<EpubImportPreset>('markdown');
const includeDescription = ref(true);
const setCurrent = ref(true);

function submit(): void {
  if (props.busy) return;
  emit('derive', {
    ...(props.format !== 'cbz'
      ? { strategy: { preset: preset.value, include_description: includeDescription.value } }
      : {}),
    setCurrent: setCurrent.value
  });
}
</script>

<style scoped>
.archive-derive {
  display: grid;
  gap: 10px;
  margin-top: 12px;
  max-width: 420px;
}

.archive-derive-field {
  display: grid;
  gap: 6px;
}

.archive-derive-option {
  align-items: center;
  display: flex;
  gap: 8px;
}

.archive-derive-error {
  color: var(--danger-text);
  margin: 0;
}
</style>
