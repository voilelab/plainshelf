<template>
  <section class="panel settings-group">
    <h3>{{ t('settings.pageTurn.title') }}</h3>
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
const { animatePageTurns, setAnimatePageTurns } = usePageTurnPreference();

const switchId = `page-turn-${useId()}`;
const labelId = `page-turn-label-${useId()}`;
const descriptionId = `page-turn-description-${useId()}`;
</script>

<style scoped src="../styles/settings-form.css"></style>
