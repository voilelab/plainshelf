<template>
  <section class="sidebar-section" :aria-label="title">
    <div class="sidebar-header-row">
      <SidebarSectionToggle :section="section" :collapsed="collapsed" @click="emit('toggle')" />
      <slot name="action" />
    </div>
    <component
      :is="nav ? 'nav' : 'div'"
      v-show="!collapsed"
      :id="`sidebar-section-${section}`"
      :class="[{ 'sidebar-nav-list': nav }, 'sidebar-foldable-content']"
      :aria-label="nav ? title : undefined"
    >
      <slot />
    </component>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from '@/i18n';
import SidebarSectionToggle from '@/layouts/components/SidebarSectionToggle.vue';
import type { SidebarSectionKey } from '@/layouts/composables/useSidebarLayout';

const props = defineProps<{
  section: SidebarSectionKey;
  collapsed: boolean;
  nav?: boolean;
}>();
const emit = defineEmits<{ toggle: [] }>();

const { t } = useI18n();
const title = computed(() => t(`layout.sections.${props.section}`));
</script>

<style scoped>
.sidebar-section {
  margin: 0;
}

.sidebar-header-row {
  align-items: center;
  display: flex;
  gap: 4px;
  min-height: 28px;
  margin: 15px 0 4px;
}

.sidebar-foldable-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
</style>
