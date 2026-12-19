<template>
  <div class="mobile-lan-finder" aria-live="polite">
    <span class="mobile-lan-finder-title">{{ t('mobileLanFinder.title') }}</span>
    <ul v-if="shares.length" class="mobile-lan-finder-list">
      <li v-for="share in shares" :key="share.name">
        <button
          type="button"
          class="button mobile-lan-finder-share"
          :aria-label="t('mobileLanFinder.pick', { address: address(share) })"
          @click="emit('pick', shareUrl(share))"
        >
          <span class="mobile-lan-finder-name">{{ share.name }}</span>
          <span class="mobile-lan-finder-address">{{ address(share) }}</span>
        </button>
      </li>
    </ul>
    <p v-else class="mobile-lan-finder-hint">{{ t(emptyKey) }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { PluginListenerHandle } from '@capacitor/core';
import { useI18n } from '@/i18n';
import { LanShare, type NearbyLanShare } from '@/features/mobile/utils/lanShare';

const SEARCH_GRACE_MS = 4000;

const emit = defineEmits<{ (event: 'pick', url: string): void }>();
const { t } = useI18n();
const shares = ref<NearbyLanShare[]>([]);
const failed = ref(false);
const searching = ref(true);
const emptyKey = computed(() =>
  failed.value ? 'mobileLanFinder.failed' : searching.value ? 'mobileLanFinder.searching' : 'mobileLanFinder.none'
);

let handle: PluginListenerHandle | null = null;
let graceTimer: ReturnType<typeof setTimeout> | undefined;
let alive = true;

function address(share: NearbyLanShare): string {
  return `${share.host}:${share.port}`;
}

function shareUrl(share: NearbyLanShare): string {
  const path = share.path.startsWith('/') ? share.path : `/${share.path}`;
  return `http://${address(share)}${path.endsWith('/') ? path : `${path}/`}`;
}

onMounted(async () => {
  graceTimer = setTimeout(() => { searching.value = false; }, SEARCH_GRACE_MS);
  try {
    const listening = await LanShare.addListener('lanSharesFound', (found) => {
      shares.value = found.shares;
      failed.value = found.failed;
    });
    if (!alive) {
      await listening.remove();
      return;
    }
    handle = listening;
    await LanShare.startDiscovery();
    if (!alive) await LanShare.stopDiscovery();
  } catch {
    failed.value = true;
  }
});

onBeforeUnmount(() => {
  alive = false;
  clearTimeout(graceTimer);
  void handle?.remove();
  if (handle) void LanShare.stopDiscovery().catch(() => {});
  handle = null;
});
</script>

<style scoped>
.mobile-lan-finder { display: grid; gap: 6px; }
.mobile-lan-finder-title { color: var(--text); font-size: 0.85rem; font-weight: 600; }
.mobile-lan-finder-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.mobile-lan-finder-share { width: 100%; display: grid; justify-items: start; gap: 2px; text-align: start; }
.mobile-lan-finder-address { color: var(--muted); font-size: 0.8rem; overflow-wrap: anywhere; }
.mobile-lan-finder-hint { margin: 0; color: var(--muted); font-size: 0.8rem; }
</style>
