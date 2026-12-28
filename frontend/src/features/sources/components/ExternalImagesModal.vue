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
        <p class="external-images-host">
          {{ applying ? t('sources.externalImages.applying') : t('sources.externalImages.currentSite', { host: currentHost }) }}
        </p>
      </div>

      <div v-else :id="descriptionId" class="external-images-body">
        <p role="status">{{ downloadedText }}</p>
        <template v-if="failures.length">
          <p>{{ t('sources.externalImages.failed', { count: failures.length }) }}</p>
          <div class="external-images-bulk">
            <button class="button" type="button" :disabled="applying" @click="emit('choose-all', false)">
              {{ t('sources.externalImages.keepAll') }}
            </button>
            <button class="button" type="button" :disabled="applying" @click="emit('choose-all', true)">
              {{ t('sources.externalImages.deleteAll') }}
            </button>
            <button class="button external-images-retry" type="button" :disabled="applying" @click="emit('retry')">
              {{ t('sources.externalImages.retry') }}
            </button>
          </div>
          <ul class="external-images-failures">
            <li v-for="(failure, index) in failures" :key="failure.url">
              <strong v-if="failure.alt.trim()">{{ failure.alt }}</strong>
              <span class="external-images-url">{{ failure.url }}</span>
              <span class="external-images-place">{{ placeText(failure) }}</span>
              <span>{{ failureReason(failure.code) }}</span>
              <fieldset class="external-images-choice" :disabled="applying" :aria-label="failure.alt.trim() || failure.url">
                <label v-for="remove in [false, true]" :key="String(remove)">
                  <input
                    type="radio"
                    :name="`${descriptionId}-${index}`"
                    :checked="deletions.has(failure.url) === remove"
                    @change="emit('choose', failure.url, remove)"
                  />
                  {{ remove ? t('sources.externalImages.delete') : t('sources.externalImages.keep') }}
                </label>
              </fieldset>
            </li>
          </ul>
        </template>
        <p v-if="hasChanges">{{ t('sources.externalImages.notAppliedYet') }}</p>
        <p v-if="applyError" class="error" role="alert">{{ t(`sources.externalImages.errors.${applyError}`) }}</p>
      </div>

      <footer class="external-images-actions">
        <button class="button" type="button" :disabled="applying" @click="emit('close')">{{ closeText }}</button>
        <button v-if="step === 'confirm'" class="button primary" type="button" @click="emit('download')">
          {{ t('sources.externalImages.download', { count: imageCount }) }}
        </button>
        <button
          v-else-if="step === 'result'"
          class="button primary"
          type="button"
          :disabled="!hasChanges || applying || applyError === 'changed' || applyError === 'unconfirmed'"
          @click="emit('apply')"
        >
          {{ applying ? t('sources.externalImages.applying') : applyText }}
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

interface FailedImage {
  url: string;
  alt: string;
  chapter: string;
  places: number;
  code: string;
}

const { t } = useI18n();

const props = defineProps<{
  step: 'closed' | 'confirm' | 'downloading' | 'result';
  imageCount: number;
  sites: Array<{ host: string; count: number }>;
  processed: number;
  queued: number;
  currentHost: string;
  downloadedCount: number;
  failures: FailedImage[];
  deletions: ReadonlySet<string>;
  applying: boolean;
  applyError: 'changed' | 'apply' | 'unconfirmed' | null;
}>();

const emit = defineEmits<{
  close: [];
  download: [];
  retry: [];
  choose: [url: string, remove: boolean];
  'choose-all': [remove: boolean];
  apply: [];
}>();

const descriptionId = `external-images-${useId()}`;
const percentage = computed(() => (props.queued ? (props.processed / props.queued) * 100 : 0));
const progressText = computed(() =>
  t('sources.externalImages.progress', { done: props.processed, total: props.queued })
);
const downloadedText = computed(() =>
  props.downloadedCount > 0
    ? t('sources.externalImages.downloaded', { count: props.downloadedCount })
    : t('sources.externalImages.noneDownloaded')
);
const hasChanges = computed(() => props.downloadedCount + props.deletions.size > 0);
const applyText = computed(() =>
  t('sources.externalImages.apply', { stored: props.downloadedCount, deleted: props.deletions.size })
);
const closeText = computed(() => {
  if (props.step === 'downloading') return t('sources.externalImages.cancelDownload');
  return props.step === 'result' && !hasChanges.value ? t('sources.externalImages.close') : t('common.cancel');
});

function placeText({ chapter, places }: FailedImage): string {
  return places > 1 ? t('sources.externalImages.places', { chapter, count: places }) : chapter;
}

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
  width: min(520px, calc(100vw / var(--app-zoom, 1) - var(--safe-area-inline) - 32px));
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
  max-height: min(300px, calc(40vh / var(--app-zoom, 1)));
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
.external-images-place,
.external-images-url {
  color: var(--muted);
}

.external-images-failures li {
  display: grid;
  gap: 2px;
}

.external-images-failures li + li {
  border-top: 1px solid var(--border);
  padding-top: 8px;
}

.external-images-bulk,
.external-images-choice {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.external-images-retry {
  margin-left: auto;
}

.external-images-choice {
  border: 0;
  column-gap: 16px;
  margin: 2px 0 0;
  padding: 0;
}

.external-images-choice label {
  align-items: center;
  display: inline-flex;
  gap: 6px;
}

.external-images-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}
</style>
