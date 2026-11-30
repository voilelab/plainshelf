<template>
  <section class="series-end" data-series-end :aria-label="t('reader.seriesEnd.label')">
    <p class="series-end-mark">{{ t('reader.seriesEnd.finished') }}</p>
    <p class="series-end-position">
      {{ t('reader.seriesEnd.position', { name: position.name, position: position.position, total: position.total }) }}
    </p>
    <template v-if="position.next">
      <p class="series-end-next">
        <span>{{ t('reader.seriesEnd.next') }}</span>
        <strong>{{ position.next.title }}</strong>
        <BookDownloadBadge :state="position.next.download_state" />
      </p>
      <button class="button primary" type="button" data-testid="series-continue" @click="emit('continue')">
        {{ nextHasProgress ? t('reader.seriesEnd.resume') : t('reader.seriesEnd.continue') }}
      </button>
    </template>
    <p v-else class="series-end-next">{{ t('reader.seriesEnd.last') }}</p>
    <button class="button series-end-series" type="button" @click="emit('openSeries')">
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
  gap: 10px;
  margin: 48px auto 24px;
  padding: 24px 16px;
  max-width: 520px;
  border-top: 1px solid color-mix(in srgb, currentColor 22%, transparent);
  text-align: center;
}

.series-end p {
  margin: 0;
}

.series-end-mark {
  font-size: 0.85rem;
  letter-spacing: 0.2em;
  opacity: 0.7;
}

.series-end-position {
  font-size: 0.9rem;
  opacity: 0.8;
}

.series-end-next {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  overflow-wrap: anywhere;
}

.series-end .button {
  min-height: 44px;
}
</style>
