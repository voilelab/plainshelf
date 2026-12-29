<template>
  <span class="sidebar-nav-icon" aria-hidden="true">
    <Icon :name="name" />
  </span>
</template>

<script setup lang="ts">
import Icon from '@/components/Icon.vue';
import type { SidebarNavIconName } from '@/types/sidebarNavIcon';

defineProps<{
  name: SidebarNavIconName;
}>();
</script>

<style scoped>
.sidebar-nav-icon {
  display: inline-flex;
  flex: 0 0 auto;
  height: 19px;
  width: 19px;
}

.sidebar-nav-icon svg {
  display: block;
  height: 19px;
  width: 19px;
}
</style>
