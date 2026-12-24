<template>
  <main class="design-catalog reading-surface" data-reader-theme="light">
    <DesignCatalogPanel
      v-for="theme in THEMES"
      :key="theme"
      :theme="theme"
      :colors="colors"
      :font-sizes="fontSizes"
      @pointerdown.capture="themePortals(theme)"
      @focusin="themePortals(theme)"
    />
  </main>
</template>

<script setup lang="ts">
import DesignCatalogPanel from '../components/DesignCatalogPanel.vue';
import { loadedColorTokens, loadedFontSizes } from '../utils/loadedStyles';
import { useToasts } from '@/composables/useToasts';

const THEMES = ['light', 'dark'] as const;

const colors = loadedColorTokens();
const fontSizes = loadedFontSizes();

function themePortals(theme: (typeof THEMES)[number]): void {
  document.documentElement.setAttribute('data-theme', theme);
}

themePortals('light');

const { showToast } = useToasts();
showToast('Regular toast');
showToast('Toast with an action', { action: { label: 'Undo', run: () => undefined } });
showToast('Danger toast', { variant: 'danger' });
</script>

<style scoped>
.design-catalog {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  height: 100vh;
  overflow: auto;
}
</style>
