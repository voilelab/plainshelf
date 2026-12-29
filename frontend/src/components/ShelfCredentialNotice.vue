<template>
  <div v-if="reconnectTo" class="shelf-credential-notice" role="alert">
    <span>{{ t('layout.shelf.credentialRefused') }}</span>
    <RouterLink :to="reconnectTo" class="button">{{ t('layout.shelf.reconnect') }}</RouterLink>
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute, type RouteLocationRaw } from 'vue-router';
import { useBookStore } from '@/composables/useBookStore';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useI18n } from '@/i18n';
import { shelfReconnectTo } from '@/providers/shelfReconnect';

const { t } = useI18n();
const route = useRoute();
const { loading } = useBookStore();
const { selectedShelf, fetchShelves } = useShelvesStore();

const reconnectTo = computed<RouteLocationRaw | null>(() => {
  const to = selectedShelf.value?.credentialRefused ? shelfReconnectTo(selectedShelf.value) : null;
  if (!to || typeof to === 'string') {
    return to;
  }
  return { ...to, query: { ...route.query, ...(to.query ?? {}) } };
});

watch(loading, (now, before) => {
  if (before && !now && selectedShelf.value?.kind === 'virtual' && shelfReconnectTo(selectedShelf.value)) {
    void fetchShelves();
  }
});
</script>

<style scoped>
.shelf-credential-notice {
  align-items: center;
  background: var(--danger-soft);
  border-radius: 9px;
  color: var(--danger-text);
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  justify-content: space-between;
  margin: 12px 16px 0;
  padding: 9px 12px;
}
</style>
