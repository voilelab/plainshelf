<template>
  <span v-if="name" class="book-series-badge" :title="`${name} ${volume}`">
    <span class="book-series-name">{{ name }}</span>{{ ' ' }}<span class="book-series-volume">{{ volume }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { Book } from '@/types/book';
import { useI18n } from '@/i18n';

const props = defineProps<{ book: Pick<Book, 'series'> }>();

const { t } = useI18n();

const name = computed(() => props.book.series?.name.trim() ?? '');
const volume = computed(() => t('bookCollection.volume', { index: String(props.book.series?.index) }));
</script>

<style scoped>
.book-series-badge {
  background: color-mix(in srgb, var(--accent) 10%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--surface));
  border-radius: 999px;
  color: color-mix(in srgb, var(--accent) 80%, var(--text));
  display: inline-flex;
  flex: 0 1 auto;
  font-size: 11px;
  font-weight: 600;
  gap: 4px;
  line-height: 1.4;
  max-width: 100%;
  min-width: 0;
  padding: 2px 8px;
  vertical-align: middle;
  white-space: nowrap;
}

.book-series-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.book-series-volume {
  flex: none;
}
</style>
