<template>
  <button
    type="button"
    class="sidebar-section-toggle"
    :class="{ 'sidebar-section-collapsed': collapsed }"
    :aria-label="t(`layout.sectionToggleLabels.${section}`)"
    :aria-expanded="!collapsed"
    :aria-controls="`sidebar-section-${section}`"
  >
    <span class="sidebar-section-title" aria-hidden="true">{{ t(`layout.sections.${section}`) }}</span>
    <Icon class="sidebar-section-toggle-icon" :name="collapsed ? 'chevron-right' : 'chevron-down'" />
  </button>
</template>

<script setup lang="ts">
import Icon from '@/components/Icon.vue';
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
  border: 0;
  border-radius: 6px;
  color: var(--sidebar-muted);
  cursor: pointer;
  display: flex;
  flex: 1;
  gap: 4px;
  min-height: 28px;
  min-width: 0;
  padding: 0 10px;
  text-align: left;
}

.sidebar-section-title {
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 1px;
}

.sidebar-section-toggle-icon {
  flex: 0 0 auto;
  height: 14px;
  opacity: 0;
  transition: opacity var(--motion-medium) var(--ease-standard);
  width: 14px;
}

.sidebar-section-toggle:hover .sidebar-section-toggle-icon,
.sidebar-section-toggle:focus-visible .sidebar-section-toggle-icon,
.sidebar-section-collapsed .sidebar-section-toggle-icon {
  opacity: 1;
}

.sidebar-section-toggle:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

@media (hover: none) {
  .sidebar-section-toggle {
    min-height: 40px;
  }

  .sidebar-section-toggle-icon {
    opacity: 1;
  }
}
</style>
