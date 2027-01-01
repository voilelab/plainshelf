<template>
  <span
    v-if="shownState"
    class="book-download-badge"
    :class="`is-${shownState}`"
    :data-download-state="shownState"
  >
    <span class="book-download-dot" aria-hidden="true"></span>
    <span class="book-download-text">{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { DownloadState } from '@/types/book';
import { useI18n } from '@/i18n';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';

const props = defineProps<{ state?: DownloadState }>();

const { t } = useI18n();

const LABEL_KEYS: Record<DownloadState, string> = {
  not_downloaded: 'bookCollection.downloadState.notDownloaded',
  downloaded: 'bookCollection.downloadState.downloaded',
  update_available: 'bookCollection.downloadState.updateAvailable',
  downloading: 'bookCollection.downloadState.downloading',
  failed: 'bookCollection.downloadState.failed'
};

const shownState = computed(() =>
  props.state === 'not_downloaded' && !getPlatformCapabilities().readingNeedsDownload ? undefined : props.state
);

const label = computed(() => (shownState.value ? t(LABEL_KEYS[shownState.value]) : ''));
</script>

<style scoped>
.book-download-badge {
  /* Every state below sets its own; this keeps the color-mix()es valid if one
     is ever added to DownloadState without a colour here. */
  --badge-color: var(--muted);
  align-items: center;
  background: color-mix(in srgb, var(--badge-color) 10%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--badge-color) 35%, var(--surface));
  border-radius: 999px;
  color: color-mix(in srgb, var(--badge-color) 80%, var(--text));
  display: inline-flex;
  flex: 0 0 auto;
  font-size: 11px;
  font-weight: 600;
  gap: 5px;
  line-height: 1.4;
  max-width: 100%;
  padding: 2px 8px;
  white-space: nowrap;
}

/* The dot repeats the state as a second, non-textual channel; the text beside
   it is what carries the meaning, so colour alone is never the difference. */
.book-download-dot {
  background: var(--badge-color);
  border-radius: 999px;
  flex: 0 0 auto;
  height: 6px;
  width: 6px;
}

.book-download-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.book-download-badge.is-not_downloaded { --badge-color: var(--muted); }
.book-download-badge.is-downloaded { --badge-color: var(--success); }
.book-download-badge.is-update_available { --badge-color: var(--warning); }
.book-download-badge.is-downloading { --badge-color: var(--accent); }
.book-download-badge.is-failed { --badge-color: var(--danger); }
</style>
