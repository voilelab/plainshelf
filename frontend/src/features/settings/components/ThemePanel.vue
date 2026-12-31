<template>
  <section class="panel settings-group">
    <h3>{{ t('settings.theme.title') }}</h3>
    <label class="setting-item">
      <div>
        <div class="setting-label">{{ t('settings.theme.label') }}</div>
        <p class="setting-description">{{ t('settings.theme.description') }}</p>
      </div>
      <SelectRoot :model-value="theme" @update:model-value="onSelect">
        <SelectTrigger class="setting-select select-trigger" data-testid="theme-select">
          <SelectValue>{{ t(themeLabelKeys[theme]) }}</SelectValue>
        </SelectTrigger>
        <SelectPortal>
          <SelectContent class="reka-menu" position="popper" align="end" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
            <SelectViewport>
              <SelectItem v-for="option in themeOptions" :key="option" class="reka-menu-item" :value="option">
                <SelectItemText>{{ t(themeLabelKeys[option]) }}</SelectItemText>
              </SelectItem>
            </SelectViewport>
          </SelectContent>
        </SelectPortal>
      </SelectRoot>
    </label>
    <label class="setting-item">
      <div>
        <div class="setting-label">{{ t('settings.palette.label') }}</div>
        <p class="setting-description">{{ t('settings.palette.description') }}</p>
      </div>
      <SelectRoot :model-value="palette" @update:model-value="onSelectPalette">
        <SelectTrigger class="setting-select select-trigger" data-testid="palette-select">
          <SelectValue>{{ t(`settings.palette.${palette}`) }}</SelectValue>
        </SelectTrigger>
        <SelectPortal>
          <SelectContent class="reka-menu" position="popper" align="end" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
            <SelectViewport>
              <SelectItem v-for="option in APP_PALETTES" :key="option" class="reka-menu-item" :value="option">
                <SelectItemText>{{ t(`settings.palette.${option}`) }}</SelectItemText>
              </SelectItem>
            </SelectViewport>
          </SelectContent>
        </SelectPortal>
      </SelectRoot>
    </label>
  </section>
</template>

<script setup lang="ts">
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
import { APP_PALETTES, parseAppPalette, useAppPalette } from '@/composables/useAppPalette';
import { parseAppTheme, useAppTheme, type AppTheme } from '@/composables/useAppTheme';
import { useI18n } from '@/i18n';
import { SELECT_SAFE_AREA_PADDING } from '@/utils/safeArea';

const { t } = useI18n();
const { theme, setTheme } = useAppTheme();
const { palette, setPalette } = useAppPalette();

const themeOptions: AppTheme[] = ['system', 'light', 'dark'];
const themeLabelKeys = {
  system: 'settings.theme.system',
  light: 'settings.theme.light',
  dark: 'settings.theme.dark'
} as const satisfies Record<AppTheme, string>;

function onSelect(value: AcceptableValue): void {
  if (typeof value === 'string') {
    setTheme(parseAppTheme(value));
  }
}

function onSelectPalette(value: AcceptableValue): void {
  if (typeof value === 'string') {
    setPalette(parseAppPalette(value));
  }
}
</script>

<style scoped src="../styles/settings-form.css"></style>
