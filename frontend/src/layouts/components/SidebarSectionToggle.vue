<template>
  <button
    type="button"
    class="sidebar-section-toggle"
    :aria-label="t(`layout.sectionToggleLabels.${section}`)"
    :aria-expanded="!collapsed"
    :aria-controls="`sidebar-section-${section}`"
  >
    <span class="sidebar-section-title" aria-hidden="true">{{ t(`layout.sections.${section}`) }}</span>
    <span class="sidebar-section-toggle-icon" aria-hidden="true">{{ collapsed ? '▸' : '▾' }}</span>
  </button>
</template>

<script setup lang="ts">
import { useI18n } from '@/i18n';
import type { SidebarSectionKey } from '@/layouts/composables/useSidebarLayout';

defineProps<{
  section: SidebarSectionKey;
  collapsed: boolean;
}>();

const { t } = useI18n();
</script>

<style scoped>
.sidebar-section-toggle {
  align-items: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--text-subtle);
  cursor: pointer;
  display: flex;
  flex: 1;
  gap: 4px;
  justify-content: space-between;
  min-height: 28px;
  min-width: 0;
  padding: 0 4px 0 0;
  text-align: left;
}

.sidebar-section-toggle:hover {
  background: var(--surface-sunken);
  border-color: var(--border);
}

.sidebar-section-toggle:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.sidebar-section-toggle .sidebar-section-title {
  flex: 1;
}

.sidebar-section-toggle-icon {
  color: var(--muted);
  flex: 0 0 auto;
  font-size: 12px;
  line-height: 1;
}
</style>
