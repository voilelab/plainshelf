<template>
  <section class="panel settings-group">
    <h3>{{ t('settings.pdfOpen.title') }}</h3>
    <label class="setting-item">
      <div>
        <div class="setting-label">{{ t('settings.pdfOpen.label') }}</div>
        <p class="setting-description">{{ t(alwaysOpensCopy ? 'settings.pdfOpen.copyDescription' : 'settings.pdfOpen.description') }}</p>
      </div>
      <OpenModeSelect
        :mode="pdfOpenMode"
        :built-in-label="t('settings.pdfOpen.builtIn')"
        :default-app-label="t('settings.pdfOpen.defaultApp')"
        @change="setPdfOpenMode"
      />
    </label>
  </section>
</template>

<script setup lang="ts">
import OpenModeSelect from '@/features/settings/components/OpenModeSelect.vue';
import { useExternalOpen } from '@/composables/useExternalOpen';
import { usePdfOpenPreference } from '@/composables/useFileOpenPreferences';
import { useI18n } from '@/i18n';

const { t } = useI18n();
const { alwaysOpensCopy } = useExternalOpen();
const { pdfOpenMode, setPdfOpenMode } = usePdfOpenPreference();
</script>

<style scoped src="../styles/settings-form.css"></style>
