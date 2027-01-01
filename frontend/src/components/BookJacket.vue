<template>
  <div
    class="book-jacket"
    :role="title ? 'img' : undefined"
    :aria-label="title || undefined"
    :aria-hidden="title ? undefined : 'true'"
    :style="{ '--jacket-bg': `var(--jacket-${jacketTone(bookId)})` }"
  >
    <div class="book-jacket-face">
      <template v-if="title">
        <span class="book-jacket-title">{{ parts.name }}</span>
        <span v-if="volume" class="book-jacket-volume">{{ volume }}</span>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from '@/i18n';
import { jacketTone, splitTitleVolume } from '@/utils/bookJacket';

const props = defineProps<{
  bookId: string;
  title: string;
  seriesIndex?: number;
}>();

const { t } = useI18n();
const parts = computed(() => splitTitleVolume(props.title));
const volume = computed(() => {
  if (parts.value.volume) return parts.value.volume;
  return props.seriesIndex === undefined ? '' : t('bookCollection.volume', { index: String(props.seriesIndex) });
});
</script>

<style scoped>
.book-jacket {
  container-type: inline-size;
  overflow: hidden;
  position: relative;
}

.book-jacket-face {
  align-items: center;
  background: linear-gradient(
      90deg,
      rgb(var(--shadow-rgb) / 0.3) 0 6%,
      rgb(var(--surface-rgb) / 0.18) 6% 7%,
      transparent 7%
    ),
    var(--jacket-bg);
  color: var(--jacket-ink);
  display: flex;
  flex-direction: column;
  font-family: var(--font-display);
  gap: 5cqi;
  inset: 0;
  justify-content: center;
  padding: 16cqi 9cqi 16cqi 15cqi;
  position: absolute;
  text-align: center;
}

.book-jacket-title {
  display: -webkit-box;
  font-size: clamp(11px, 10cqi, 24px);
  font-weight: 600;
  line-height: 1.4;
  overflow: hidden;
  overflow-wrap: anywhere;
  text-wrap: balance;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 5;
  line-clamp: 5;
}

.book-jacket-volume {
  border-top: 1px solid currentColor;
  flex: none;
  font-size: clamp(11px, 9cqi, 20px);
  line-height: 1.3;
  max-width: 100%;
  padding-top: 4cqi;
}

@container (max-width: 71px) {
  .book-jacket-title,
  .book-jacket-volume {
    display: none;
  }
}
</style>
