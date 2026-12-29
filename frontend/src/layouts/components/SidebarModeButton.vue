<template>
  <button
    class="collapse-btn"
    type="button"
    :aria-label="label"
    :title="label"
  >
    <Icon name="sidebar" />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';
import { useI18n } from '@/i18n';

const props = defineProps<{ rail: boolean }>();

const { t } = useI18n();
const label = computed(() => (props.rail ? t('layout.expandSidebar') : t('layout.collapseSidebar')));
</script>

<style scoped>
.collapse-btn {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: 8px;
  color: var(--sidebar-text);
  cursor: pointer;
  display: flex;
  flex: 0 0 36px;
  height: 36px;
  justify-content: center;
  padding: 0;
  width: 36px;
}

.collapse-btn svg {
  height: 19px;
  width: 19px;
}

.collapse-btn:hover {
  background: var(--sidebar-hover-bg);
}
</style>
