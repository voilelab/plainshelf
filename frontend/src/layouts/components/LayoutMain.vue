<template>
  <!-- Reka UI 2.10.5 SplitterPanel applies inline overflow: hidden (utils/style.ts). -->
  <div ref="scrollContainer" class="main-scroll">
    <div v-if="readOnlyBannerKey" class="read-only-banner" role="status">
      {{ t(readOnlyBannerKey) }}
    </div>
    <MainTopbar
      :narrow="narrow"
      :drawer-open="drawerOpen"
      :brand-in-sidebar="brandInSidebar"
      :location-label="currentLocationLabel"
      :back-to="topbarBackTo"
      @toggle-drawer="emit('toggle-drawer')"
    />

    <ShelfCredentialNotice v-if="hasActiveShelf && route.name !== 'mobile-shelf-reconnect'" />

    <div ref="pageArea" class="page-area" :class="{ 'page-area-tabbar': isMobileShell }">
      <RouterView v-if="canShowRouteContent" />
      <ShelfUnavailablePanel v-else :booting="booting" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, type RouteLocationRaw } from 'vue-router';
import MainTopbar from '@/components/MainTopbar.vue';
import ShelfCredentialNotice from '@/components/ShelfCredentialNotice.vue';
import { usePageScroll } from '@/composables/usePageScroll';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useI18n } from '@/i18n';
import ShelfUnavailablePanel from '@/layouts/components/ShelfUnavailablePanel.vue';
import { isMobileRuntime } from '@/providers';

const props = defineProps<{
  narrow: boolean;
  drawerOpen: boolean;
  brandInSidebar: boolean;
  hasActiveShelf: boolean;
  booting: boolean;
  currentFolder: string | undefined;
}>();
const emit = defineEmits<{ 'toggle-drawer': [] }>();

const { t } = useI18n();
const route = useRoute();
const { writeDisabledReason } = useWriteAccess();
const isMobileShell = isMobileRuntime();

const scrollContainer = ref<HTMLElement | null>(null);
const pageArea = ref<HTMLElement | null>(null);
usePageScroll(scrollContainer, pageArea);

const readOnlyBannerKey = computed(() => {
  if (writeDisabledReason.value === 'server-read-only') {
    return 'layout.readOnly.banner' as const;
  }
  if (writeDisabledReason.value === 'shelf-read-only') {
    return 'layout.readOnly.shelfBanner' as const;
  }
  return null;
});
const topbarBackTo = computed<RouteLocationRaw | null>(() => {
  const to = route.meta.backTo;
  return to ? { path: to.path, query: { ...route.query, ...to.query } } : null;
});
const canShowRouteContent = computed(() => route.meta.shelfOptional === true || props.hasActiveShelf);

const ROUTE_LOCATION_LABEL_KEYS: Record<string, string> = {
  home: 'layout.dashboard',
  library: 'layout.library',
  'read-history': 'layout.recentlyRead',
  'series-list': 'layout.series',
  'series-detail': 'layout.series',
  trash: 'layout.trash',
  downloads: 'layout.downloads',
  'admin-logs': 'layout.adminLogs',
  settings: 'layout.settings',
  'mobile-shelf-add': 'layout.shelf.manage',
  'mobile-shelf-edit': 'layout.shelf.manage',
  'mobile-shelf-reconnect': 'layout.shelf.manage',
  'duplicate-content': 'maintenance.duplicateContent',
  'similar-content': 'maintenance.similarContent',
  'not-found': 'notFound.title'
};

const currentFolderLeaf = computed(() => {
  const segments = (props.currentFolder ?? '').split('/').filter((segment) => segment.length > 0);
  return segments[segments.length - 1] ?? '';
});

const currentLocationLabel = computed(() => {
  const name = typeof route.name === 'string' ? route.name : '';

  if (name === 'library' && currentFolderLeaf.value) {
    return currentFolderLeaf.value;
  }

  const key = ROUTE_LOCATION_LABEL_KEYS[name];
  return key ? t(key) : '';
});
</script>

<style scoped>
.main-scroll {
  height: 100%;
  overflow-y: auto;
}

.read-only-banner {
  background: var(--warning-soft);
  border-bottom: 1px solid var(--warning-border);
  color: var(--warning-text);
  font-size: 13px;
  font-weight: 700;
  padding: 8px 24px;
}

.page-area {
  padding: 16px calc(24px + env(safe-area-inset-right, 0px))
    calc(16px + env(safe-area-inset-bottom, 0px)) calc(24px + env(safe-area-inset-left, 0px));
}

.page-area-tabbar {
  padding-bottom: calc(var(--mobile-tab-bar-height) + 16px + env(safe-area-inset-bottom, 0px));
}
</style>
