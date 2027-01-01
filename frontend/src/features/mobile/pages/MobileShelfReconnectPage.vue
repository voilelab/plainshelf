<template>
  <section v-if="entry" class="mobile-shelf-reconnect panel" :aria-labelledby="titleId">
    <h1 :id="titleId" class="mobile-shelf-reconnect-title">
      {{ t('mobileReconnect.title', { name: shelfEntryDisplayName(entry) }) }}
    </h1>
    <p>{{ t('mobileReconnect.help') }}</p>
    <MobileQRImport :reconnect="entry">
      <RouterLink
        class="button"
        :to="{ name: 'mobile-shelf-edit', params: { entryId: entry.id }, query: route.query }"
      >
        {{ t('mobileReconnect.manual') }}
      </RouterLink>
    </MobileQRImport>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref, useId } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import MobileQRImport from '@/features/mobile/components/MobileQRImport.vue';
import { useI18n } from '@/i18n';
import {
  isPairableEntry,
  loadShelfEntries,
  shelfEntryDisplayName,
  type DavShelfEntry
} from '@/providers/mobile/mobileConfig';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const titleId = useId();
const entry = ref<DavShelfEntry | null>(null);

onMounted(async () => {
  const { entries } = await loadShelfEntries();
  const found = entries.find((candidate) => candidate.id === route.params.entryId);
  if (!found || !isPairableEntry(found)) {
    await router.replace({ path: '/settings', query: { ...route.query, tab: 'shelves' } });
    return;
  }
  entry.value = found;
});
</script>

<style scoped>
.mobile-shelf-reconnect {
  display: grid;
  gap: 12px;
  margin: 0 auto;
  padding: 24px;
  width: min(480px, 100%);
}

.mobile-shelf-reconnect-title {
  font-size: 1.4rem;
  margin: 0;
  overflow-wrap: anywhere;
}

.mobile-shelf-reconnect p {
  margin: 0;
}
</style>
