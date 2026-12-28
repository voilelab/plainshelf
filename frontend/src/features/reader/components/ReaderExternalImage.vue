<template>
  <div class="reader-external-image">
    <strong v-if="alt">{{ alt }}</strong>
    <span>{{ t('reader.externalImage.notDownloaded') }}</span>
    <RouterLink v-if="canDownload" :to="{ name: 'book-sources-edit', params: { bookId } }">
      {{ t('reader.externalImage.download') }}
    </RouterLink>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useI18n } from '@/i18n';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';

defineProps<{
  bookId: string;
  alt: string;
}>();

const { t } = useI18n();
const { writesEnabled } = useWriteAccess();
const canDownload = computed(
  () => writesEnabled.value && getPlatformCapabilities().shelves?.browserStorage !== true
);
</script>

<style scoped>
.reader-external-image {
  align-items: center;
  border: 1px dashed rgb(var(--reader-line-rgb) / 0.45);
  border-radius: 8px;
  color: var(--reader-muted);
  display: flex;
  flex-direction: column;
  font-size: 0.85em;
  gap: 0.25rem;
  line-height: 1.5;
  margin: 1.5rem 0;
  padding: 1.25rem 1rem;
  text-align: center;
}

.reader-external-image strong {
  color: var(--reader-ink-soft);
}

.reader-external-image a {
  color: var(--reader-heading);
  text-decoration: underline;
}
</style>
