<template>
  <BaseDialog :open="open" :title="t('reader.fontDialog.title')" @close="emit('close')">
    <section class="panel font-selection-modal reading-surface" :data-reader-theme="theme">
      <header class="font-selection-header">
        <div>
          <h3>{{ t('reader.fontDialog.title') }}</h3>
          <p>{{ t('reader.fontDialog.description') }}</p>
        </div>
        <button class="icon-close" type="button" :aria-label="t('reader.fontDialog.close')" @click="emit('close')">×</button>
      </header>

      <RadioGroupRoot
        class="font-selection-list"
        :model-value="fontFamily"
        :aria-label="t('reader.fontDialog.optionsLabel')"
        @update:model-value="onSelect"
      >
        <RadioGroupItem
          v-for="option in fontOptions"
          :key="option.id"
          class="font-selection-option"
          :value="option.id"
          :style="{ fontFamily: option.cssFamily }"
        >
          <span class="font-selection-option-copy">
            <strong>{{ t(option.labelKey) }}</strong>
            <span>{{ t(option.descriptionKey) }}</span>
            <span class="font-selection-sample" lang="zh-Hant">{{ t('reader.fontDialog.sample') }}</span>
          </span>
          <RadioGroupIndicator class="font-selection-check" aria-hidden="true">✓</RadioGroupIndicator>
        </RadioGroupItem>
      </RadioGroupRoot>

      <h4 class="reader-theme-heading">{{ t('reader.fontDialog.themeHeading') }}</h4>
      <RadioGroupRoot
        class="reader-theme-list"
        orientation="horizontal"
        :model-value="theme"
        :aria-label="t('reader.fontDialog.themeOptionsLabel')"
        @update:model-value="onSelectTheme"
      >
        <RadioGroupItem
          v-for="option in READER_THEMES"
          :key="option"
          class="reader-theme-option"
          :value="option"
        >
          <span class="reader-theme-swatch reading-surface" :data-reader-theme="option" aria-hidden="true">Aa</span>
          <span>{{ t(`reader.fontDialog.themes.${option}`) }}</span>
        </RadioGroupItem>
      </RadioGroupRoot>

      <template v-if="offerMarginBackdrop">
        <div class="reader-page-turn-option">
          <span :id="marginLabelId">{{ t('reader.fontDialog.marginBackdrop.label') }}</span>
          <BaseSwitch
            :model-value="marginBackdrop"
            :disabled="!hasShelfBackdrop"
            :aria-labelledby="marginLabelId"
            :aria-describedby="marginHintId"
            @update:model-value="setMarginBackdrop"
          />
        </div>
        <p :id="marginHintId" class="reader-option-hint">
          {{ t(`reader.fontDialog.marginBackdrop.${hasShelfBackdrop ? 'wideOnly' : 'chooseFirst'}`) }}
        </p>
      </template>

      <div class="reader-typography-header">
        <h4 class="reader-theme-heading">{{ t('reader.fontDialog.typography.heading') }}</h4>
        <button
          class="button reader-typography-reset"
          type="button"
          :disabled="isDefaultTypography"
          @click="resetTypography"
        >
          {{ t('reader.fontDialog.typography.reset') }}
        </button>
      </div>
      <div v-for="field in typographyFields" :key="field.id" class="reader-typography-field">
        <span :id="field.labelId">{{ t(`reader.fontDialog.typography.${field.id}.label`) }}</span>
        <RadioGroupRoot
          class="reader-typography-options"
          orientation="horizontal"
          :model-value="typography[field.id]"
          :aria-labelledby="field.labelId"
          @update:model-value="setTypography(field.id, String($event))"
        >
          <RadioGroupItem
            v-for="option in field.options"
            :key="option"
            class="reader-typography-option"
            :value="option"
          >
            {{ t(`reader.fontDialog.typography.${field.id}.options.${option}`) }}
          </RadioGroupItem>
        </RadioGroupRoot>
      </div>
      <div class="reader-typography-sample" :style="sampleStyle" aria-hidden="true">
        <p>{{ t('reader.fontDialog.typography.sampleFirst') }}</p>
        <p>{{ t('reader.fontDialog.typography.sampleSecond') }}</p>
      </div>

      <h4 class="reader-theme-heading">{{ t('reader.fontDialog.pageTurnHeading') }}</h4>
      <div class="reader-page-turn-option">
        <span :id="pagedLabelId">{{ t('reader.fontDialog.pagedLabel') }}</span>
        <BaseSwitch
          :model-value="readingMode === 'pages'"
          :aria-labelledby="pagedLabelId"
          @update:model-value="onTogglePaged"
        />
      </div>
      <div class="reader-page-turn-option">
        <span :id="pageTurnLabelId">{{ t('reader.fontDialog.pageTurnLabel') }}</span>
        <BaseSwitch
          :model-value="animatePageTurns"
          :aria-labelledby="pageTurnLabelId"
          @update:model-value="setAnimatePageTurns"
        />
      </div>

      <button class="button font-selection-done" type="button" @click="emit('close')">
        {{ t('reader.fontDialog.done') }}
      </button>
    </section>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue';
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot } from 'reka-ui';
import BaseDialog from '@/components/BaseDialog.vue';
import BaseSwitch from '@/components/BaseSwitch.vue';
import { usePageTurnPreference } from '@/composables/usePageTurnPreference';
import {
  getReaderFontFamily,
  READER_FONT_OPTIONS,
  READER_THEMES,
  type ReaderFont,
  type ReaderTheme
} from '@/features/reader/composables/useReaderSettings';
import { useMarginBackdrop } from '@/features/reader/composables/useMarginBackdrop';
import {
  READER_TYPOGRAPHY_FIELDS,
  READER_TYPOGRAPHY_OPTIONS,
  readerTypographyStyle,
  useReaderTypography
} from '@/features/reader/composables/useReaderTypography';
import { useI18n } from '@/i18n';

const props = defineProps<{
  open: boolean;
  fontFamily: ReaderFont;
  theme: ReaderTheme;
  offerMarginBackdrop?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  select: [font: ReaderFont];
  selectTheme: [theme: ReaderTheme];
}>();

const { t } = useI18n();
const { animatePageTurns, setAnimatePageTurns, readingMode, setReadingMode } = usePageTurnPreference();
const { typography, isDefaultTypography, setTypography, resetTypography } = useReaderTypography();
const {
  available: hasShelfBackdrop,
  enabled: marginBackdrop,
  setEnabled: setMarginBackdrop
} = useMarginBackdrop();
const marginLabelId = `margin-backdrop-label-${useId()}`;
const marginHintId = `margin-backdrop-hint-${useId()}`;
const typographyId = useId();
const typographyFields = READER_TYPOGRAPHY_FIELDS.map((id) => ({
  id,
  labelId: `typography-${id}-${typographyId}`,
  options: READER_TYPOGRAPHY_OPTIONS[id]
}));
const sampleStyle = computed(() => ({
  fontFamily: getReaderFontFamily(props.fontFamily),
  ...readerTypographyStyle(typography.value)
}));
const pageTurnLabelId = `page-turn-label-${useId()}`;
const pagedLabelId = `paged-label-${useId()}`;

function onTogglePaged(value: boolean): void {
  setReadingMode(value ? 'pages' : 'scroll');
}

const fontOptions = READER_FONT_OPTIONS.map((option) => ({
  ...option,
  labelKey: `reader.fontDialog.fonts.${option.id}.label`,
  descriptionKey: `reader.fontDialog.fonts.${option.id}.description`
}));

function onSelect(value: unknown): void {
  const option = fontOptions.find((candidate) => candidate.id === value);
  if (option) {
    emit('select', option.id);
  }
}

function onSelectTheme(value: unknown): void {
  const theme = READER_THEMES.find((candidate) => candidate === value);
  if (theme) {
    emit('selectTheme', theme);
  }
}
</script>

<style scoped src="../styles/reader-modal.css"></style>
