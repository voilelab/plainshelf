<template>
  <section class="series-end" data-series-end :aria-label="t('reader.seriesEnd.label')">
    <p class="series-end-mark">{{ t('reader.seriesEnd.finished') }}</p>
    <p class="series-end-position">
      {{ t('reader.seriesEnd.position', { name: position.name, position: position.position, total: position.total }) }}
    </p>
    <button
      v-if="position.next"
      class="series-end-next"
      type="button"
      data-testid="series-continue"
      @click="emit('continue')"
    >
      <span class="series-end-next-text">
        <span class="series-end-next-label">
          {{ t('reader.nextBook') }} · {{ nextHasProgress ? t('reader.seriesEnd.resume') : t('reader.seriesEnd.continue') }}
        </span>
        <strong class="series-end-next-title">{{ position.next.title }}</strong>
        <BookDownloadBadge :state="position.next.download_state" />
      </span>
      <span class="series-end-arrow" aria-hidden="true">→</span>
    </button>
    <p v-else class="series-end-last">{{ t('reader.seriesEnd.last') }}</p>
    <button class="series-end-link" type="button" @click="emit('openSeries')">
      {{ t('reader.seriesEnd.openSeries') }}
    </button>
  </section>
</template>

<script setup lang="ts">
import BookDownloadBadge from '@/components/BookDownloadBadge.vue';
import { useI18n } from '@/i18n';
import type { SeriesPosition } from '@/utils/series';

defineProps<{
  position: SeriesPosition;
  nextHasProgress: boolean;
}>();

const emit = defineEmits<{
  continue: [];
  openSeries: [];
}>();

const { t } = useI18n();
</script>

<style scoped>
.series-end {
  display: grid;
  justify-items: center;
  gap: 12px;
  margin: 48px auto 24px;
  padding: 28px 16px 8px;
  max-width: 420px;
  border-top: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  text-align: center;
}

.series-end p {
  margin: 0;
}

.series-end-mark {
  font-size: 0.8rem;
  letter-spacing: 0.3em;
  opacity: 0.7;
}

.series-end-position {
  font-size: 0.9rem;
  opacity: 0.75;
}

.series-end-next {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  min-height: 64px;
  margin-top: 4px;
  padding: 12px 16px;
  border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, currentColor 3%, transparent);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--motion-medium) var(--ease-standard),
    border-color var(--motion-medium) var(--ease-standard);
}

.series-end-next:hover {
  border-color: color-mix(in srgb, currentColor 40%, transparent);
  background: color-mix(in srgb, currentColor 7%, transparent);
}

.series-end-next-text {
  display: grid;
  justify-items: start;
  gap: 4px;
  flex: 1;
  min-width: 0;
}

.series-end-next-label {
  font-size: 0.8rem;
  opacity: 0.7;
}

.series-end-next-title {
  font-size: 1.05rem;
  overflow-wrap: anywhere;
}

.series-end-arrow {
  font-size: 1.25rem;
  opacity: 0.6;
  transition:
    transform var(--motion-medium) var(--ease-standard),
    opacity var(--motion-medium) var(--ease-standard);
}

.series-end-next:hover .series-end-arrow {
  opacity: 1;
  transform: translateX(3px);
}

.series-end-last {
  font-size: 0.95rem;
}

.series-end-link {
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
  opacity: 0.7;
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, currentColor 35%, transparent);
  text-underline-offset: 4px;
  cursor: pointer;
}

.series-end-link:hover {
  opacity: 1;
  text-decoration-color: currentColor;
}
</style>
