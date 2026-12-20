<template>
  <span v-if="label" class="book-series-badge" :title="label">{{ label }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { Book } from '@/types/book';
import { useI18n } from '@/i18n';

const props = defineProps<{ book: Pick<Book, 'series'> }>();

const { t } = useI18n();

const label = computed(() => {
  const name = props.book.series?.name.trim();
  if (!name) return '';
  return t('bookDetail.seriesValue', { name, index: String(props.book.series!.index) });
});
</script>

<style scoped>
.book-series-badge {
  background: color-mix(in srgb, var(--accent) 10%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--surface));
  border-radius: 999px;
  color: color-mix(in srgb, var(--accent) 80%, var(--text));
  display: inline-block;
  flex: 0 1 auto;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  padding: 2px 8px;
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}
</style>
