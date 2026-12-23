<template>
  <div v-if="visible" class="lan-notice" role="status" data-testid="lan-exposure-notice">
    <span class="lan-notice__icon" aria-hidden="true">⚠</span>
    <p class="lan-notice__text">
      <strong>{{ t('security.lanNotice.title') }}</strong>
      {{ t('security.lanNotice.body') }}
      <a class="lan-notice__link" :href="DOCS_URL" target="_blank" rel="noopener noreferrer">
        {{ t('security.lanNotice.docsLink') }}
      </a>
    </p>
    <button type="button" class="lan-notice__dismiss" data-testid="lan-exposure-dismiss" @click="dismiss">
      {{ t('security.lanNotice.dismiss') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { isInsecurePublicAccess, isMockApiMode } from '@/api/client';
import { getServerAccess } from '@/api/serverAccess';
import { preferenceRef } from '@/composables/preferenceRef';
import { useI18n } from '@/i18n';
import { isMobileRuntime } from '@/providers/runtime';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';

const DOCS_URL = 'https://github.com/voilelab/plainshelf/blob/main/docs/deployment-and-threat-model.md';

const { t } = useI18n();
const dismissedAddr = preferenceRef('lanExposureNoticeDismissedAddr', {
  parse: (raw) => raw ?? '',
  serialize: (value) => value || null
});
const exposedAddr = ref('');

const visible = computed(() => exposedAddr.value !== '' && exposedAddr.value !== dismissedAddr.value.value);

function dismiss(): void {
  dismissedAddr.set(exposedAddr.value);
}

onMounted(async () => {
  const serverWebBuild = !getPlatformCapabilities().shelves && !isMobileRuntime() && !isMockApiMode();
  if (!serverWebBuild || isInsecurePublicAccess()) return;
  const access = await getServerAccess().catch(() => null);
  if (access && !access.loopback_only) exposedAddr.value = access.listen_addr;
});
</script>

<style scoped>
.lan-notice {
  align-items: flex-start;
  background: var(--warning-soft);
  border: 1px solid var(--warning-border);
  border-radius: 10px;
  bottom: 16px;
  box-shadow: 0 2px 8px rgb(var(--shadow-rgb) / 0.18);
  color: var(--warning-text);
  display: flex;
  font-size: 13px;
  gap: 10px;
  left: 16px;
  line-height: 1.45;
  max-width: min(520px, calc(100vw - 32px));
  padding: 10px 12px;
  position: fixed;
  z-index: 1900;
}

.lan-notice__icon {
  font-size: 15px;
}

.lan-notice__text {
  flex: 1;
  margin: 0;
  min-width: 0;
}

.lan-notice__link {
  color: inherit;
  text-decoration: underline;
  white-space: nowrap;
}

.lan-notice__dismiss {
  background: transparent;
  border: 1px solid var(--warning-border);
  border-radius: 6px;
  color: inherit;
  cursor: pointer;
  flex-shrink: 0;
  font-size: 12px;
  padding: 3px 10px;
}
</style>
