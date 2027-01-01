<template>
  <section class="panel settings-group">
    <h3>{{ t('settings.epubOpen.title') }}</h3>
    <label class="setting-item">
      <div>
        <div class="setting-label">{{ t('settings.epubOpen.label') }}</div>
        <p class="setting-description">{{ t('settings.epubOpen.description') }}</p>
      </div>
      <OpenModeSelect
        :mode="epubOpenMode"
        :built-in-label="t('settings.epubOpen.builtIn')"
        :default-app-label="t('settings.epubOpen.defaultApp')"
        @change="setEpubOpenMode"
      />
    </label>
  </section>
</template>

<script setup lang="ts">
import OpenModeSelect from '@/features/settings/components/OpenModeSelect.vue';
import { useEpubOpenPreference } from '@/composables/useFileOpenPreferences';
import { useI18n } from '@/i18n';

const { t } = useI18n();
const { epubOpenMode, setEpubOpenMode } = useEpubOpenPreference();
</script>

<style scoped src="../styles/settings-form.css"></style>
