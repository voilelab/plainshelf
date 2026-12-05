<template>
  <section class="panel settings-group">
    <h3>{{ t('settings.pageTurn.title') }}</h3>
    <label class="setting-item" :for="pagedSwitchId">
      <div>
        <span :id="pagedLabelId" class="setting-label">
          {{ t('settings.pageTurn.pagedLabel') }}
        </span>
        <p :id="pagedDescriptionId" class="setting-description">
          {{ t('settings.pageTurn.pagedDescription') }}
        </p>
      </div>
      <BaseSwitch
        :id="pagedSwitchId"
        :model-value="readingMode === 'pages'"
        :aria-labelledby="pagedLabelId"
        :aria-describedby="pagedDescriptionId"
        @update:model-value="onTogglePaged"
      />
    </label>
    <label class="setting-item" :for="switchId">
      <div>
        <span :id="labelId" class="setting-label">
          {{ t('settings.pageTurn.label') }}
        </span>
        <p :id="descriptionId" class="setting-description">
          {{ t('settings.pageTurn.description') }}
        </p>
      </div>
      <BaseSwitch
        :id="switchId"
        :model-value="animatePageTurns"
        :aria-labelledby="labelId"
        :aria-describedby="descriptionId"
        @update:model-value="setAnimatePageTurns"
      />
    </label>
  </section>
</template>

<script setup lang="ts">
import { useId } from 'vue';
import BaseSwitch from '@/components/BaseSwitch.vue';
import { usePageTurnPreference } from '@/composables/usePageTurnPreference';
import { useI18n } from '@/i18n';

const { t } = useI18n();
const { animatePageTurns, setAnimatePageTurns, readingMode, setReadingMode } = usePageTurnPreference();

const switchId = `page-turn-${useId()}`;
const labelId = `page-turn-label-${useId()}`;
const descriptionId = `page-turn-description-${useId()}`;
const pagedSwitchId = `paged-${useId()}`;
const pagedLabelId = `paged-label-${useId()}`;
const pagedDescriptionId = `paged-description-${useId()}`;

function onTogglePaged(value: boolean): void {
  setReadingMode(value ? 'pages' : 'scroll');
}
</script>

<style scoped src="../styles/settings-form.css"></style>
