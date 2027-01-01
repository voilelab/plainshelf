<template>
  <div class="layout-root" :class="[shelfBackdropClass, pageBackdropClass, { 'keyboard-open': keyboardOpen }]" :style="shelfBackdropStyle">
    <FolderDialogs :folder-management="folderManagement" />
    <BookBatchProgressModal />

    <div
      v-if="isNarrowViewport && drawerOpen"
      class="sidebar-backdrop"
      aria-hidden="true"
      @click="drawerOpen = false"
    ></div>

    <SplitterGroup
      direction="horizontal"
      as="div"
      auto-save-id="plainshelf-sidebar"
      :keyboard-resize-by="16"
      class="layout-splitter"
    >
      <SplitterPanel
        ref="sidebarPanelRef"
        as="aside"
        class="sidebar"
        :class="{
          'sidebar-drawer-open': isNarrowViewport && drawerOpen,
          'sidebar-rail': isRailSidebar,
          'sidebar-above-tab-bar': isMobileShell
        }"
        size-unit="px"
        :default-size="240"
        :min-size="isRailSidebar ? RAIL_SIDEBAR_WIDTH : 200"
        :max-size="isRailSidebar ? RAIL_SIDEBAR_WIDTH : 300"
      >
        <LayoutSidebar
          :rail="isRailSidebar"
          :show-rail-nav="showRailNav"
          :collapsed-sections="collapsedSidebarSections"
          :has-active-shelf="hasActiveShelf"
          :folder-management="folderManagement"
          @toggle-mode="toggleSidebarMode"
          @toggle-section="toggleSidebarSection"
        />
      </SplitterPanel>

      <SplitterResizeHandle
        as="div"
        class="reka-resize-handle"
        :class="{ 'rail-hidden': isRailSidebar }"
        :disabled="isRailSidebar"
        :hit-area-margins="SIDEBAR_RESIZE_HIT_AREA_MARGINS"
      />

      <SplitterPanel as="main" class="main-content">
        <LayoutMain
          :narrow="isNarrowViewport"
          :drawer-open="drawerOpen"
          :brand-in-sidebar="!isRailSidebar && !isNarrowViewport"
          :has-active-shelf="hasActiveShelf"
          :booting="booting"
          :current-folder="currentFolder"
          @toggle-drawer="drawerOpen = !drawerOpen"
        />
      </SplitterPanel>
    </SplitterGroup>

    <MobileTabBar v-if="isMobileShell && !keyboardOpen" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { SplitterGroup, SplitterPanel, SplitterResizeHandle } from 'reka-ui';
import { useRoute } from 'vue-router';
import BookBatchProgressModal from '@/components/BookBatchProgressModal.vue';
import MobileTabBar from '@/components/MobileTabBar.vue';
import { useBookStore } from '@/composables/useBookStore';
import { useFolderStore } from '@/composables/useFolderStore';
import { useServerMode } from '@/composables/useServerMode';
import { useShelfBackdrop } from '@/composables/useShelfBackdrop';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useSoftKeyboard } from '@/composables/useSoftKeyboard';
import FolderDialogs from '@/layouts/components/FolderDialogs.vue';
import LayoutMain from '@/layouts/components/LayoutMain.vue';
import LayoutSidebar from '@/layouts/components/LayoutSidebar.vue';
import { useFolderManagement } from '@/layouts/composables/useFolderManagement';
import {
  RAIL_SIDEBAR_WIDTH,
  SIDEBAR_RESIZE_HIT_AREA_MARGINS,
  useSidebarLayout
} from '@/layouts/composables/useSidebarLayout';
import { isMobileRuntime } from '@/providers';

const {
  sidebarPanelRef,
  isRailSidebar,
  showRailNav,
  isNarrowViewport,
  drawerOpen,
  collapsedSidebarSections,
  toggleSidebarMode,
  toggleSidebarSection
} = useSidebarLayout();

const isMobileShell = isMobileRuntime();
const keyboardOpen = useSoftKeyboard(isMobileShell);

watch(
  keyboardOpen,
  (open) => {
    if (open) document.activeElement?.scrollIntoView({ block: 'nearest' });
  },
  { flush: 'post' }
);

const { books, loading, fetchBooks } = useBookStore();
const { loading: foldersLoading, loaded: foldersLoaded, fetchFolders } = useFolderStore();
const folderManagement = useFolderManagement();
const { currentFolder } = folderManagement;
const { loaded: shelvesLoaded, selectedShelfID, ensureShelvesLoaded } = useShelvesStore();
const { fetchServerMode } = useServerMode();
const route = useRoute();
const { layoutClass: shelfBackdropClass, contentClass, layoutStyle: shelfBackdropStyle } = useShelfBackdrop();
const pageBackdropClass = computed(() => (route.meta.shelfBackdrop ? contentClass.value : ''));
const booting = ref(true);
const hasActiveShelf = computed(() => shelvesLoaded.value && selectedShelfID.value.length > 0);

onMounted(async () => {
  try {
    await fetchServerMode();
    await ensureShelvesLoaded();
  } finally {
    booting.value = false;
  }

  if (!hasActiveShelf.value) {
    return;
  }

  if (!foldersLoaded.value && !foldersLoading.value) {
    await fetchFolders();
  }

  if (books.value.length === 0 && !loading.value) {
    await fetchBooks();
  }
});
</script>

<style scoped>
.layout-root {
  display: flex;
  height: calc(100vh / var(--app-zoom, 1));
  width: calc(100vw / var(--app-zoom, 1));
  overflow: hidden;
}

.keyboard-open {
  --mobile-tab-bar-height: 0px;
}

.layout-splitter {
  flex: 1;
  min-width: 0;
  min-height: 0;
}

/* ── Sidebar ── */
.sidebar {
  border-right: 1px solid var(--border);
  background: var(--sidebar-bg);
  backdrop-filter: blur(8px);
  display: flex;
  flex-direction: column;
}

@media (min-width: 769px) {
  .sidebar-above-tab-bar {
    padding: env(safe-area-inset-top, 0px) 0
      calc(var(--mobile-tab-bar-height) + env(safe-area-inset-bottom, 0px));
  }
}

.shelf-backdrop-color .sidebar {
  background: var(--shelf-backdrop-color);
}

.shelf-backdrop-image .sidebar {
  background:
    linear-gradient(var(--shelf-backdrop-scrim), var(--shelf-backdrop-scrim)),
    var(--shelf-backdrop-image) center / cover no-repeat;
}

.reka-resize-handle.rail-hidden {
  display: none;
}

.main-content {
  flex: 1;
  max-width: none;
  background: var(--surface);
  min-width: 0;
}

.shelf-backdrop-content {
  --content-ink-soft: var(--text-secondary);
  --content-link: color-mix(in srgb, var(--accent-text) 70%, var(--text));
}

.shelf-backdrop-content .main-content {
  --accent-text: var(--content-link);
  --muted: var(--text-secondary);
  --muted-soft: var(--text-secondary);
  --paper-gradient: none;
  --text-subtle: var(--text-secondary);
  isolation: isolate;
  position: relative;
}

.shelf-backdrop-content .main-content::before {
  background: var(--content-backdrop-fill);
  content: '';
  inset: 0;
  opacity: var(--content-backdrop-opacity);
  pointer-events: none;
  position: absolute;
  z-index: -1;
}

/* ── Narrow viewport (mobile): sidebar becomes an off-canvas drawer ── */

.sidebar-backdrop {
  background: rgb(var(--shadow-rgb) / 0.45);
  inset: 0;
  position: fixed;
  z-index: 40;
}

/* Keep in sync with NARROW_VIEWPORT_QUERY in composables/useViewport.ts. */
@media (max-width: 768px) {
  /* position:fixed takes the sidebar out of the splitter's flex flow, so the
     main panel gets the full width and the splitter's inline flex-basis on
     the sidebar stops mattering. Drag/collapse make no sense here. */
  .sidebar {
    bottom: 0;
    box-shadow: 4px 0 24px rgb(var(--shadow-rgb) / 0.25);
    left: 0;
    /* Off-canvas and full-height, so it spans the status and gesture bars on
       the edge-to-edge Android shell. box-sizing is border-box globally, so
       this insets the content without widening the drawer. */
    padding: env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px)
      env(safe-area-inset-left, 0px);
    position: fixed;
    top: 0;
    transform: translateX(-105%);
    transition: transform var(--motion-slow) var(--ease-standard);
    width: min(300px, calc(100vw / var(--app-zoom, 1) - 48px));
    z-index: 41;
  }

  .sidebar.sidebar-drawer-open {
    transform: translateX(0);
  }

  .reka-resize-handle {
    display: none;
  }
}
</style>
