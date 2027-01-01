<template>
  <div class="reader-layout" :class="{ 'reading-surface': !followsAppTheme }">
    <RouterView v-if="hasActiveShelf" />
    <section v-else class="reader-no-shelf" role="status">
      <h2 v-if="!shelfPending">{{ t('layout.shelf.unavailableTitle') }}</h2>
      <p>{{ shelfUnavailableMessage }}</p>
      <RouterLink v-if="!shelfPending" :to="shelfUnavailableActionTo" class="button">{{ shelfUnavailableActionLabel }}</RouterLink>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { appBackdrop, useScreenBackdrop } from '@/composables/useScreenBackdrop';
import { useServerMode } from '@/composables/useServerMode';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useShelfUnavailableNotice } from '@/layouts/composables/useShelfUnavailableNotice';
import { useI18n } from '@/i18n';

const { t } = useI18n();
const route = useRoute();
const followsAppTheme = computed(() => route.meta.followsAppTheme === true);
useScreenBackdrop(() => (followsAppTheme.value ? appBackdrop.value : 'light'));
const { loading: shelvesLoading, loaded: shelvesLoaded, selectedShelfID, ensureShelvesLoaded } =
  useShelvesStore();
const { fetchServerMode } = useServerMode();

const booting = ref(true);

const hasActiveShelf = computed(
  () => !booting.value && shelvesLoaded.value && selectedShelfID.value.length > 0
);
const shelfPending = computed(() => booting.value || shelvesLoading.value);
const {
  message: shelfUnavailableMessage,
  actionLabel: shelfUnavailableActionLabel,
  actionTo: shelfUnavailableActionTo
} = useShelfUnavailableNotice(shelfPending);

onMounted(async () => {
  try {
    await Promise.all([fetchServerMode(), ensureShelvesLoaded()]);
  } finally {
    booting.value = false;
  }
});
</script>

<style scoped>
.reader-layout {
  height: calc(100vh / var(--app-zoom, 1));
  width: calc(100vw / var(--app-zoom, 1));
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  background: var(--reader-backdrop);
}

.reader-no-shelf {
  background: rgb(var(--surface-rgb) / 0.86);
  border: 1px solid var(--border);
  border-radius: 12px;
  display: grid;
  gap: 10px;
  left: 50%;
  max-width: 560px;
  padding: 24px;
  position: fixed;
  top: 50%;
  transform: translate(-50%, -50%);
  width: min(560px, calc(100vw / var(--app-zoom, 1) - 48px));
}

.reader-no-shelf h2,
.reader-no-shelf p {
  margin: 0;
}

.reader-no-shelf .button {
  justify-self: start;
}
</style>
