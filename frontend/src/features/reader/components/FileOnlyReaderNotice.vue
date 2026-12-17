<template>
  <section class="file-only" data-testid="reader-file-only">
    <h1 class="file-only-title">{{ title }}</h1>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-else-if="!loading">
      <p class="file-only-message">{{ t('reader.fileOnly.message') }}</p>
      <button v-if="showBookDetail" class="button primary" type="button" @click="emit('openBookDetail')">
        {{ t('reader.fileOnly.openDetail') }}
      </button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from '@/i18n';

defineProps<{
  title: string;
  loading: boolean;
  error: string;
  showBookDetail: boolean;
}>();

const emit = defineEmits<{
  openBookDetail: [];
}>();

const { t } = useI18n();
</script>

<style scoped>
.file-only {
  display: grid;
  justify-items: center;
  gap: 16px;
  max-width: 480px;
  margin: 96px auto;
  padding: 0 16px;
  text-align: center;
}

.file-only-title {
  margin: 0;
  font-size: 1.25rem;
}

.file-only-message {
  margin: 0;
  opacity: 0.8;
}
</style>
