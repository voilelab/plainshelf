<template>
  <div class="reader-find" role="group" :aria-label="t('reader.search.results')">
    <button class="reader-find-query" type="button" :aria-label="t('reader.search.showResults')" @click="emit('showResults')">
      <Icon name="search" />
      <span>{{ query }}</span>
    </button>
    <span class="reader-find-position" role="status">{{ current + 1 }} / {{ total }}</span>
    <button
      class="button reader-find-button"
      type="button"
      :aria-label="t('reader.search.previous')"
      :disabled="current <= 0"
      @click="emit('previous')"
    >
      <Icon name="chevron-up" />
    </button>
    <button
      class="button reader-find-button"
      type="button"
      :aria-label="t('reader.search.next')"
      :disabled="current >= total - 1"
      @click="emit('next')"
    >
      <Icon name="chevron-down" />
    </button>
    <button class="button reader-find-button" type="button" :aria-label="t('reader.search.close')" @click="emit('close')">×</button>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/Icon.vue';
import { useI18n } from '@/i18n';

defineProps<{
  query: string;
  current: number;
  total: number;
}>();

const emit = defineEmits<{
  previous: [];
  next: [];
  showResults: [];
  close: [];
}>();

const { t } = useI18n();
</script>

<style scoped>
.reader-find {
  flex: none;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto auto auto;
  align-items: center;
  gap: 6px;
  padding: 6px max(10px, env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left));
  border-block: 1px solid rgb(var(--reader-line-rgb) / 0.2);
  background: rgb(var(--reader-chrome-rgb) / 0.96);
  color: var(--reader-ink-soft);
}

.reader-find-query {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
}

.reader-find-query svg {
  flex: none;
  width: 16px;
  height: 16px;
}

.reader-find-query span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reader-find-position {
  color: var(--reader-muted);
  font-size: 0.88rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.reader-find-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 40px;
  min-height: 40px;
  padding: 0;
}

.reader-find-button svg {
  width: 18px;
  height: 18px;
}
</style>
