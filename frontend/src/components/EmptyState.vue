<template>
  <div class="empty-state">
    <Icon :name="icon" class="empty-state-icon" />
    <p class="empty-state-title">{{ title }}</p>
    <p v-if="description" class="empty-state-description">{{ description }}</p>
    <div v-if="$slots.actions" class="empty-state-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
import Icon from './Icon.vue';
import type { IconName } from '@/components/icons/registry';

defineProps<{
  icon: IconName;
  title: string;
  description?: string;
}>();
</script>

<style scoped>
.empty-state {
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 48px 16px;
  text-align: center;
}

.empty-state-icon {
  color: var(--muted);
  height: 40px;
  margin-bottom: 4px;
  width: 40px;
}

.empty-state-title {
  color: var(--text);
  font-size: 16px;
  font-weight: 600;
  margin: 0;
}

.empty-state-description {
  color: var(--muted);
  font-size: 14px;
  margin: 0;
  max-width: 48ch;
}

.empty-state-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  margin-top: 8px;
}
</style>
