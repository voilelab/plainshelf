<template>
  <BaseDialog
    :open="step !== 'closed'"
    :title="t('sources.externalImages.title')"
    :dismissible="step === 'confirm'"
    :busy="applying"
    :described-by="descriptionId"
    @close="emit('close')"
  >
    <section class="panel external-images-modal">
      <h2>{{ t('sources.externalImages.title') }}</h2>

      <div v-if="step === 'confirm'" :id="descriptionId" class="external-images-body">
        <p>{{ t('sources.externalImages.intro', { count: imageCount }) }}</p>
        <ul class="external-images-sites">
          <li v-for="site in sites" :key="site.host">
            <span class="external-images-host">{{ site.host }}</span>
            <span class="external-images-count">{{ t('sources.externalImages.siteCount', { count: site.count }) }}</span>
          </li>
        </ul>
        <p>{{ t('sources.externalImages.ipNotice') }}</p>
      </div>

      <div v-else-if="step === 'downloading'" :id="descriptionId" class="external-images-body">
        <p role="status">{{ progressText }}</p>
        <ProgressBar :value="percentage" :label="progressText" />
        <p class="external-images-host">{{ t('sources.externalImages.currentSite', { host: currentHost }) }}</p>
      </div>

      <div v-else :id="descriptionId" class="external-images-body">
        <p role="status">{{ downloadedText }}</p>
        <template v-if="failures.length">
          <p>{{ t('sources.externalImages.failed', { count: failures.length }) }}</p>
          <ul class="external-images-failures">
            <li v-for="failure in failures" :key="failure.url">
              <strong v-if="failure.alt.trim()">{{ failure.alt }}</strong>
              <span class="external-images-url">{{ failure.url }}</span>
              <span>{{ failureReason(failure.code) }}</span>
            </li>
          </ul>
        </template>
        <p v-if="downloadedCount > 0">{{ t('sources.externalImages.notAppliedYet') }}</p>
        <p v-if="applyError" class="error" role="alert">{{ t(`sources.externalImages.errors.${applyError}`) }}</p>
      </div>

      <footer class="external-images-actions">
        <button class="button" type="button" :disabled="applying" @click="emit('close')">{{ closeText }}</button>
        <button v-if="step === 'confirm'" class="button primary" type="button" @click="emit('download')">
          {{ t('sources.externalImages.download', { count: imageCount }) }}
        </button>
        <button
          v-else-if="step === 'result' && downloadedCount > 0"
          class="button primary"
          type="button"
          :disabled="applying || applyError === 'changed' || applyError === 'unconfirmed'"
          @click="emit('apply')"
        >
          {{ applying ? t('sources.externalImages.applying') : t('sources.externalImages.apply') }}
        </button>
      </footer>
    </section>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue';
import BaseDialog from '@/components/BaseDialog.vue';
import ProgressBar from '@/components/ProgressBar.vue';
import { useI18n } from '@/i18n';

const { t } = useI18n();

const props = defineProps<{
  step: 'closed' | 'confirm' | 'downloading' | 'result';
  imageCount: number;
  sites: Array<{ host: string; count: number }>;
  processed: number;
  currentHost: string;
  downloadedCount: number;
  failures: Array<{ url: string; alt: string; code: string }>;
  applying: boolean;
  applyError: 'changed' | 'apply' | 'unconfirmed' | null;
}>();

const emit = defineEmits<{
  close: [];
  download: [];
  apply: [];
}>();

const descriptionId = `external-images-${useId()}`;
const percentage = computed(() => (props.imageCount ? (props.processed / props.imageCount) * 100 : 0));
const progressText = computed(() =>
  t('sources.externalImages.progress', { done: props.processed, total: props.imageCount })
);
const downloadedText = computed(() =>
  props.downloadedCount > 0
    ? t('sources.externalImages.downloaded', { count: props.downloadedCount })
    : t('sources.externalImages.noneDownloaded')
);
const closeText = computed(() => {
  if (props.step === 'downloading') return t('sources.externalImages.cancelDownload');
  return props.step === 'result' && props.downloadedCount === 0 ? t('sources.externalImages.close') : t('common.cancel');
});

function failureReason(code: string): string {
  const key = `sources.externalImages.reasons.${code}`;
  const reason = t(key);
  return reason === key ? t('sources.externalImages.reasons.unknown') : reason;
}
</script>

<style scoped>
.external-images-modal {
  display: grid;
  gap: 14px;
  padding: 18px;
  width: min(520px, calc(100vw / var(--app-zoom, 1) - 32px));
}

.external-images-modal h2 {
  font-size: 20px;
  line-height: 1.2;
  margin: 0;
}

.external-images-body {
  display: grid;
  font-size: 14px;
  gap: 10px;
  line-height: 1.5;
  min-width: 0;
  overflow-wrap: anywhere;
}

.external-images-body p {
  margin: 0;
}

.external-images-sites,
.external-images-failures {
  border: 1px solid var(--border);
  border-radius: 8px;
  display: grid;
  gap: 8px;
  list-style: none;
  margin: 0;
  max-height: 220px;
  overflow: auto;
  padding: 10px 12px;
}

.external-images-sites li {
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.external-images-count {
  flex-shrink: 0;
}

.external-images-count,
.external-images-url {
  color: var(--muted);
}

.external-images-failures li {
  display: grid;
  gap: 2px;
}

.external-images-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}
</style>
