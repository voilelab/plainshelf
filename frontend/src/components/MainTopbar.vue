<template>
  <header class="topbar">
    <div class="topbar-left">
      <RouterLink
        v-if="backTo"
        :to="backTo"
        class="menu-btn back-btn"
        :aria-label="t('common.back')"
      >
        <Icon name="back" />
      </RouterLink>
      <button
        v-else-if="narrow"
        class="menu-btn"
        type="button"
        :aria-label="t(drawerOpen ? 'layout.closeMenu' : 'layout.openMenu')"
        :aria-expanded="drawerOpen"
        @click="emit('toggle-drawer')"
      >
        <Icon name="menu" />
      </button>
      <h1 class="brand" :class="{ 'brand-in-sidebar': brandInSidebar }">
        <AppBrand class="brand-lockup" />
      </h1>
      <span
        v-if="narrow && locationLabel"
        class="topbar-location"
        :title="locationLabel"
      >{{ locationLabel }}</span>
      <nav
        v-if="showHistoryControls"
        class="history-controls"
        :aria-label="t('layout.desktopHistoryNavigation')"
      >
        <button type="button" class="history-btn" :aria-label="t('layout.previousPage')" @click="goToPreviousPage">
          ←
        </button>
        <button type="button" class="history-btn" :aria-label="t('layout.nextPage')" @click="goToNextPage">
          →
        </button>
      </nav>
    </div>
    <div class="topbar-controls">
      <label class="language-select">
        <span>{{ t('language.label') }}</span>
        <SelectRoot :model-value="locale" @update:model-value="onLocaleSelect">
          <SelectTrigger class="button language-select-control">
            <SelectValue />
          </SelectTrigger>
          <SelectPortal>
            <SelectContent class="reka-menu" position="popper" align="end" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
              <SelectViewport>
                <SelectItem v-for="lang in supportedLocales" :key="lang" class="reka-menu-item" :value="lang">
                  <SelectItemText>{{ t(localeLabelKeyMap[lang]) }}</SelectItemText>
                </SelectItem>
              </SelectViewport>
            </SelectContent>
          </SelectPortal>
        </SelectRoot>
      </label>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
  type AcceptableValue
} from 'reka-ui';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import AppBrand from '@/components/AppBrand.vue';
import Icon from '@/components/Icon.vue';
import { isWailsRuntime } from '@/providers';
import { useI18n } from '@/i18n';
import { SELECT_SAFE_AREA_PADDING } from '@/utils/safeArea';

defineProps<{
  narrow: boolean;
  drawerOpen: boolean;
  brandInSidebar: boolean;
  locationLabel: string;
  backTo?: RouteLocationRaw | null;
}>();

const emit = defineEmits<{
  'toggle-drawer': [];
}>();

const { locale, setLocale, supportedLocales, t } = useI18n();

const showHistoryControls = computed(() => isWailsRuntime());

const localeLabelKeyMap: Record<(typeof supportedLocales)[number], 'language.en' | 'language.zhHant'> = {
  en: 'language.en',
  'zh-Hant': 'language.zhHant'
};

function goToPreviousPage(): void {
  window.history.back();
}

function goToNextPage(): void {
  window.history.forward();
}

function onLocaleSelect(value: AcceptableValue): void {
  if (typeof value !== 'string') {
    return;
  }

  if (supportedLocales.includes(value as (typeof supportedLocales)[number])) {
    setLocale(value as (typeof supportedLocales)[number]);
  }
}
</script>

<style scoped>
/* Sticks to the top of the viewport, so on the Android shell — which targets
   SDK 36, past the SDK 35 cutoff where edge-to-edge became mandatory — it sits
   under the status bar unless it carries the top inset itself. Insets are 0
   everywhere else, leaving the padding unchanged. */
.topbar {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--topbar-bg);
  border-bottom: 1px solid var(--border);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(14px + env(safe-area-inset-top, 0px)) calc(24px + env(safe-area-inset-right, 0px))
    14px calc(24px + env(safe-area-inset-left, 0px));
}

.topbar-left {
  align-items: center;
  display: inline-flex;
  gap: 10px;
  min-width: 0;
}

.menu-btn {
  align-items: center;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  font-size: 16px;
  height: 34px;
  justify-content: center;
  width: 38px;
}

.menu-btn svg {
  height: 18px;
  width: 18px;
}

.history-controls {
  align-items: center;
  display: inline-flex;
  gap: 6px;
}

.history-btn {
  align-items: center;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  font-size: 16px;
  height: 34px;
  justify-content: center;
  line-height: 1;
  width: 38px;
}

.history-btn:hover {
  background: var(--surface-sunken);
}

.topbar-controls {
  display: inline-flex;
  gap: 10px;
}

.language-select {
  align-items: center;
  display: inline-flex;
  gap: 8px;
}

.language-select span {
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}

.language-select-control {
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text);
  font-size: 13px;
  min-height: 32px;
  padding: 0 8px;
}

.brand {
  display: inline-flex;
  font-size: inherit;
  margin: 0;
}

.brand-lockup {
  font-size: 20px;
}

.brand-lockup :deep(.app-brand-mark) {
  height: 26px;
  width: 26px;
}

.brand-in-sidebar {
  clip: rect(0, 0, 0, 0);
  height: 1px;
  overflow: hidden;
  position: absolute;
  white-space: nowrap;
  width: 1px;
}

.topbar-location {
  color: var(--text);
  font-size: 15px;
  font-weight: 600;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Keep in sync with NARROW_VIEWPORT_QUERY in composables/useViewport.ts. */
@media (max-width: 768px) {
  .topbar {
    padding: calc(10px + env(safe-area-inset-top, 0px)) calc(12px + env(safe-area-inset-right, 0px))
      10px calc(12px + env(safe-area-inset-left, 0px));
  }

  /* Language is a set-once preference; on a narrow screen it moves into the
     Settings page (its own tab) and the top bar spends that space on the
     brand-icon-plus-location pairing instead. The brand text collapses to the
     icon on a platform where the user already knows the app — but stays in the
     accessibility tree (visually hidden, not display:none) so the <h1> keeps a
     non-empty accessible name for screen readers. */
  .brand-lockup :deep(.app-brand-name) {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    border: 0;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
  }

  .topbar-controls {
    display: none;
  }
}
</style>
