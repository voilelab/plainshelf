<template>
  <span class="app-brand">
    <svg class="app-brand-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M3 4h3v16H3zM9 4h3v16H9zM14 6l3-1 5 14-3 1z" />
    </svg>
    <span class="app-brand-name">{{ t('app.name') }}</span>
  </span>
</template>

<script setup lang="ts">
import { useI18n } from '@/i18n';

const { t } = useI18n();
</script>

<style scoped>
.app-brand {
  align-items: center;
  color: var(--text);
  display: inline-flex;
  font-size: 22px;
  font-weight: 700;
  gap: 10px;
  letter-spacing: -0.8px;
  line-height: 1.2;
  white-space: nowrap;
}

.app-brand-mark {
  color: var(--sidebar-active-text);
  fill: none;
  flex: 0 0 auto;
  height: 32px;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.75;
  width: 32px;
}
</style>
