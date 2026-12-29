<template>
  <template v-if="showRailNav">
    <SidebarRailNav :items="railNavItems" />
    <div class="sidebar-rail-footer">
      <SidebarModeButton :rail="rail" @click="emit('toggle-mode')" />
    </div>
  </template>

  <div v-else class="sidebar-inner" @dragover="onDragOver" @dragleave="onDragLeave" @drop="stop">
    <div class="sidebar-layout">
      <div class="sidebar-top">
        <AppBrand class="sidebar-brand" aria-hidden="true" />
        <SidebarShelfPicker :picker="shelfPicker" />
      </div>

      <div class="sidebar-scroll">
        <SidebarFoldableSection
          v-if="hasActiveShelf || showDownloads"
          nav
          section="library"
          :collapsed="collapsedSections.library"
          @toggle="emit('toggle-section', 'library')"
        >
          <template v-if="hasActiveShelf">
            <SidebarAllBooksRow
              :active="route.name === 'library' && !currentFolder"
              :read-only="!writesEnabled"
              @select="onSelectFolder('')"
              @create-folder="openCreateFolderModal('/')"
              @move-book="onMoveBook"
              @move-folder="onMoveFolder"
            />
            <RouterLink to="/home" class="sidebar-nav-item" exact-active-class="active">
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
            <RouterLink to="/series" class="sidebar-nav-item" :class="{ active: onSeriesRoute }">
              <SidebarNavIcon name="series" />
              <span>{{ t('layout.series') }}</span>
            </RouterLink>
          </template>
          <RouterLink v-if="showDownloads" to="/downloads" class="sidebar-nav-item" exact-active-class="active">
            <SidebarNavIcon name="downloads" />
            <span>{{ t('layout.downloads') }}</span>
          </RouterLink>
          <RouterLink
            v-if="hasActiveShelf && libraryEditingAvailable"
            to="/trash"
            class="sidebar-nav-item"
            exact-active-class="active"
          >
            <SidebarNavIcon name="trash" />
            <span>{{ t('layout.trash') }}</span>
          </RouterLink>
        </SidebarFoldableSection>

        <SidebarFolderSection
          v-if="hasActiveShelf"
          :collapsed="collapsedSections.folders"
          :folder-management="folderManagement"
          @toggle="emit('toggle-section', 'folders')"
        />

        <SidebarFoldableSection
          v-if="hasActiveShelf && (libraryEditingAvailable || showLogs)"
          nav
          section="manage"
          :collapsed="collapsedSections.manage"
          @toggle="emit('toggle-section', 'manage')"
        >
          <template v-if="libraryEditingAvailable">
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
          </template>
          <RouterLink v-if="showLogs" to="/admin/logs" class="sidebar-nav-item" exact-active-class="active">
            <SidebarNavIcon name="logs" />
            <span>{{ t('layout.adminLogs') }}</span>
          </RouterLink>
        </SidebarFoldableSection>
      </div>

      <div class="sidebar-footer" :class="{ 'sidebar-footer-mode-only': isMobileShell }">
        <RouterLink
          v-if="!isMobileShell"
          to="/settings"
          class="sidebar-nav-item sidebar-footer-link"
          exact-active-class="active"
        >
          <SidebarNavIcon name="settings" />
          <span>{{ t('layout.settings') }}</span>
        </RouterLink>
        <SidebarModeButton class="sidebar-footer-mode" :rail="rail" @click="emit('toggle-mode')" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppBrand from '@/components/AppBrand.vue';
import SidebarAllBooksRow from '@/components/SidebarAllBooksRow.vue';
import SidebarNavIcon from '@/components/SidebarNavIcon.vue';
import SidebarRailNav, { type SidebarRailItem } from '@/components/SidebarRailNav.vue';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { useShelfCapabilities } from '@/composables/useShelfCapabilities';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useI18n } from '@/i18n';
import SidebarFoldableSection from '@/layouts/components/SidebarFoldableSection.vue';
import SidebarFolderSection from '@/layouts/components/SidebarFolderSection.vue';
import SidebarModeButton from '@/layouts/components/SidebarModeButton.vue';
import SidebarShelfPicker from '@/layouts/components/SidebarShelfPicker.vue';
import type { FolderManagement } from '@/layouts/composables/useFolderManagement';
import { useDragAutoScroll } from '@/layouts/composables/useDragAutoScroll';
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
const { libraryEditingAvailable, serverAdminAvailable, writesEnabled } = useWriteAccess();
const { currentFolder, onSelectFolder, openCreateFolderModal, onMoveBook, onMoveFolder } = props.folderManagement;
const { onDragOver, onDragLeave, stop } = useDragAutoScroll();

const hasDownloadsStore = computed(() =>
  useShelfCapabilities().download.value && Boolean(getBookshelfProvider().listDownloadedBookEntries)
);

const isMobileShell = isMobileRuntime();
const showDownloads = computed(() => hasDownloadsStore.value && !isMobileShell);
const showLogs = computed(() => serverAdminAvailable.value && !isMobileShell);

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
.sidebar-inner {
  container: sidebar / size;
  flex: 1;
  min-height: 0;
}

.sidebar-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 0 16px;
}

.sidebar-top {
  flex: none;
}

.sidebar-brand {
  min-height: 66px;
  padding-left: 9px;
}

.sidebar-scroll {
  flex: 1;
  margin: 0 -16px;
  min-height: 0;
  overflow-y: auto;
  padding: 0 16px 12px;
  scrollbar-width: thin;
}

.sidebar-footer {
  align-items: center;
  border-top: 1px solid var(--border);
  display: flex;
  flex: none;
  gap: 4px;
  padding: 10px 0;
}

.sidebar-footer-link {
  flex: 1;
  min-width: 0;
}

.sidebar-footer-mode {
  margin-left: auto;
}

.sidebar-rail-footer {
  border-top: 1px solid var(--border);
  display: flex;
  flex: none;
  justify-content: center;
  padding: 10px 0;
}

@container sidebar (max-height: 440px) {
  .sidebar-layout {
    display: block;
    overflow-y: auto;
  }

  .sidebar-scroll {
    overflow: visible;
  }
}

@media (max-width: 768px) {
  .sidebar-footer-mode,
  .sidebar-footer-mode-only {
    display: none;
  }
}
</style>
