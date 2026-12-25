<template>
  <button
    class="collapse-btn"
    type="button"
    :aria-label="rail ? t('layout.expandSidebar') : t('layout.collapseSidebar')"
    @click="emit('toggle-mode')"
  >
    {{ rail ? '→' : '←' }}
  </button>

  <SidebarRailNav v-if="showRailNav" :items="railNavItems" />

  <div v-else class="sidebar-inner">
    <SidebarShelfPicker :picker="shelfPicker" />

    <template v-if="hasActiveShelf">
      <div class="sidebar-nav-divider" role="presentation"></div>

      <SidebarFoldableSection
        nav
        section="reading"
        :collapsed="collapsedSections.reading"
        @toggle="emit('toggle-section', 'reading')"
      >
        <RouterLink
          to="/home"
          class="sidebar-nav-item"
          exact-active-class="active"
        >
          <SidebarNavIcon name="dashboard" />
          <span>{{ t('layout.dashboard') }}</span>
        </RouterLink>
        <RouterLink
          v-if="!isMobileShell"
          to="/read-history"
          class="sidebar-nav-item"
          exact-active-class="active"
        >
          <SidebarNavIcon name="recently-read" />
          <span>{{ t('layout.recentlyRead') }}</span>
        </RouterLink>
        <RouterLink
          to="/series"
          class="sidebar-nav-item"
          :class="{ active: onSeriesRoute }"
        >
          <SidebarNavIcon name="series" />
          <span>{{ t('layout.series') }}</span>
        </RouterLink>
        <RouterLink
          v-if="libraryEditingAvailable"
          to="/trash"
          class="sidebar-nav-item"
          exact-active-class="active"
        >
          <SidebarNavIcon name="trash" />
          <span>{{ t('layout.trash') }}</span>
        </RouterLink>
      </SidebarFoldableSection>

      <div class="sidebar-nav-divider" role="presentation"></div>

      <SidebarFolderSection
        :collapsed="collapsedSections.folders"
        :folder-management="folderManagement"
        @toggle="emit('toggle-section', 'folders')"
      />

      <template v-if="libraryEditingAvailable">
        <div class="sidebar-nav-divider" role="presentation"></div>

        <SidebarFoldableSection
          nav
          section="maintenance"
          :collapsed="collapsedSections.maintenance"
          @toggle="emit('toggle-section', 'maintenance')"
        >
          <RouterLink
            v-for="item in MAINTENANCE_NAV_ITEMS"
            :key="item.key"
            :to="item.to"
            class="sidebar-nav-item"
            exact-active-class="active"
          >
            <SidebarNavIcon v-if="item.icon" :name="item.icon" />
            <span>{{ t(item.labelKey) }}</span>
          </RouterLink>
        </SidebarFoldableSection>
      </template>
    </template>

    <template v-if="hasDownloadsStore && !isMobileShell">
      <div class="sidebar-nav-divider" role="presentation"></div>
      <section class="sidebar-section" :aria-label="t('layout.downloads')">
        <nav class="sidebar-nav-list" :aria-label="t('layout.downloads')">
          <RouterLink to="/downloads" class="sidebar-nav-item" exact-active-class="active">
            <SidebarNavIcon name="downloads" />
            <span>{{ t('layout.downloads') }}</span>
          </RouterLink>
        </nav>
      </section>
    </template>

    <template v-if="!isMobileShell">
      <div class="sidebar-nav-divider" role="presentation"></div>

      <SidebarFoldableSection
        nav
        section="admin"
        :collapsed="collapsedSections.admin"
        @toggle="emit('toggle-section', 'admin')"
      >
        <RouterLink
          v-if="hasActiveShelf && serverAdminAvailable"
          to="/admin/logs"
          class="sidebar-nav-item"
          exact-active-class="active"
        >
          <SidebarNavIcon name="logs" />
          <span>{{ t('layout.adminLogs') }}</span>
        </RouterLink>
        <RouterLink to="/settings" class="sidebar-nav-item" exact-active-class="active">
          <SidebarNavIcon name="settings" />
          <span>{{ t('layout.settings') }}</span>
        </RouterLink>
      </SidebarFoldableSection>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import SidebarNavIcon from '@/components/SidebarNavIcon.vue';
import SidebarRailNav, { type SidebarRailItem } from '@/components/SidebarRailNav.vue';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { useShelfCapabilities } from '@/composables/useShelfCapabilities';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useI18n } from '@/i18n';
import SidebarFoldableSection from '@/layouts/components/SidebarFoldableSection.vue';
import SidebarFolderSection from '@/layouts/components/SidebarFolderSection.vue';
import SidebarShelfPicker from '@/layouts/components/SidebarShelfPicker.vue';
import type { FolderManagement } from '@/layouts/composables/useFolderManagement';
import { useShelfPicker } from '@/layouts/composables/useShelfPicker';
import type { SidebarSectionKey } from '@/layouts/composables/useSidebarLayout';
import { getBookshelfProvider, isMobileRuntime } from '@/providers';
import { MAINTENANCE_NAV_ITEMS } from '@/utils/maintenance';

const props = defineProps<{
  rail: boolean;
  showRailNav: boolean;
  collapsedSections: Record<SidebarSectionKey, boolean>;
  hasActiveShelf: boolean;
  folderManagement: FolderManagement;
}>();
const emit = defineEmits<{
  'toggle-mode': [];
  'toggle-section': [section: SidebarSectionKey];
}>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { fetchBooks } = useBookStore();
const { fetchFolders } = useFolderStore();
const { libraryEditingAvailable, serverAdminAvailable } = useWriteAccess();

const hasDownloadsStore = computed(() =>
  useShelfCapabilities().download.value && Boolean(getBookshelfProvider().listDownloadedBookEntries)
);

const isMobileShell = isMobileRuntime();

const onSeriesRoute = computed(() => route.name === 'series-list' || route.name === 'series-detail');
const railNavItems = computed<SidebarRailItem[]>(() => {
  const items: SidebarRailItem[] = [];
  if (props.hasActiveShelf) {
    items.push({ to: '/home', icon: 'dashboard', label: t('layout.dashboard') });
    items.push({ to: '/read-history', icon: 'recently-read', label: t('layout.recentlyRead') });
    items.push({ to: '/series', icon: 'series', label: t('layout.series') });
    if (libraryEditingAvailable.value) {
      items.push({ to: '/trash', icon: 'trash', label: t('layout.trash') });
    }
  }
  if (hasDownloadsStore.value) {
    items.push({ to: '/downloads', icon: 'downloads', label: t('layout.downloads') });
  }
  if (props.hasActiveShelf && serverAdminAvailable.value) {
    items.push({ to: '/admin/logs', icon: 'logs', label: t('layout.adminLogs') });
  }
  items.push({ to: '/settings', icon: 'settings', label: t('layout.settings') });
  return items;
});

const shelfPicker = useShelfPicker({
  onServerShelfSelected: async () => {
    props.folderManagement.clearFolderErrors();
    await Promise.all([fetchFolders(), fetchBooks()]);
    await router.push({ path: '/books', query: { page: '1' } });
  }
});
</script>

<style scoped>
.collapse-btn {
  align-items: center;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  font-size: 12px;
  font-weight: 700;
  height: 24px;
  justify-content: center;
  margin: 12px auto 0;
  width: 24px;
}

.collapse-btn:hover {
  background: var(--surface-sunken);
}

.sidebar-inner {
  flex: 1;
  min-height: 0;
  min-width: 176px;
  overflow-y: auto;
  padding: 8px;
}

@media (max-width: 768px) {
  .collapse-btn {
    display: none;
  }
}
</style>
