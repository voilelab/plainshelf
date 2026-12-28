<template>
  <section class="sidebar-section" :aria-label="title">
    <div v-if="$slots.action" class="sidebar-header-row sidebar-foldable-header">
      <SidebarSectionToggle :section="section" :collapsed="collapsed" @click="emit('toggle')" />
      <slot name="action" />
    </div>
    <SidebarSectionToggle v-else :section="section" :collapsed="collapsed" @click="emit('toggle')" />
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
.sidebar-header-row {
  align-items: center;
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
}

.sidebar-foldable-header {
  gap: 8px;
}

.sidebar-foldable-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
</style>
