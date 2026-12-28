<template>
  <section class="no-shelf-panel" role="status">
    <h2 v-if="!pending">{{ t('layout.shelf.unavailableTitle') }}</h2>
    <p>{{ message }}</p>
    <RouterLink v-if="!pending" :to="actionTo" class="button">{{ actionLabel }}</RouterLink>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useI18n } from '@/i18n';
import { useShelfUnavailableNotice } from '@/layouts/composables/useShelfUnavailableNotice';

const props = defineProps<{ booting: boolean }>();

const { t } = useI18n();
const { loading } = useShelvesStore();
const pending = computed(() => props.booting || loading.value);
const { message, actionLabel, actionTo } = useShelfUnavailableNotice(pending);
</script>

<style scoped>
.no-shelf-panel {
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 12px;
  color: var(--text);
  display: grid;
  gap: 10px;
  margin: 32px auto;
  max-width: 560px;
  padding: 24px;
}

.no-shelf-panel h2,
.no-shelf-panel p {
  margin: 0;
}

.no-shelf-panel .button {
  justify-self: start;
}
</style>
