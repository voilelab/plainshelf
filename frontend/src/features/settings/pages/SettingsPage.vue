<template>
  <section class="settings-page">
    <header class="settings-header">
      <div>
        <h2>{{ t('settings.title') }}</h2>
        <p>{{ t('settings.description') }}</p>
      </div>
      <button v-if="loadFailed" class="button" type="button" :disabled="loading || saving" @click="loadSettings">
        {{ t('common.retry') }}
      </button>
    </header>

    <p v-if="error" class="settings-message settings-message-error" role="alert">
      {{ error }}
    </p>

    <!-- Reka UI 2.10.5 Tabs defaults unmountOnHide to true. -->
    <TabsRoot v-model="activeSettingsTab" class="settings-tabs" :unmount-on-hide="false">
      <TabsList class="settings-tabs-list" :aria-label="t('settings.title')">
        <TabsTrigger value="shelves" class="settings-tab-trigger">{{ t('settings.tabs.shelves') }}</TabsTrigger>
        <TabsTrigger value="general" class="settings-tab-trigger">{{ t('settings.tabs.general') }}</TabsTrigger>
        <TabsTrigger value="reading" class="settings-tab-trigger">{{ t('settings.tabs.reading') }}</TabsTrigger>
        <TabsTrigger v-if="serverSettingsEditable" value="import" class="settings-tab-trigger">{{
          t('settings.tabs.importCovers')
        }}</TabsTrigger>
        <TabsTrigger value="system" class="settings-tab-trigger">{{ t('settings.tabs.system') }}</TabsTrigger>
      </TabsList>

      <TabsContent value="general" class="settings-tab-content">
        <LanguagePanel />
        <ThemePanel />
        <NsfwPanel
          v-if="serverSettingsEditable"
          :value="showNsfw"
          :disabled="loading || saving"
          @change="onShowNsfwChange"
        />
        <DeviceNsfwPanel v-else :value="showNsfwOnDevice" @change="setShowNsfwOnDevice" />
      </TabsContent>

      <TabsContent value="reading" class="settings-tab-content">
        <ReaderLaunchPanel
          v-if="!isMobileRuntime()"
          :value="readerLaunchMode"
          :disabled="loading || saving"
          @change="onReaderLaunchModeChange"
        />
        <PdfOpenPanel v-if="pdfOpenAvailable" />
        <PageTurnPanel />
        <ReadHistoryPanel
          :value="readHistoryLimit"
          :disabled="loading || saving"
          @change="onReadHistoryLimitChange"
        />
      </TabsContent>

      <TabsContent v-if="serverSettingsEditable" value="import" class="settings-tab-content">
        <EpubImportPanel
          :preset="epubPreset"
          :include-description="epubIncludeDescription"
          :error="epubImportError"
          :disabled="loading || saving"
          :saving="saving"
          @update:preset="onEpubPresetChange"
          @update:include-description="epubIncludeDescription = $event"
          @save="onSaveEpubImportStrategy"
        />
        <CoverPanel :value="coverToJpg" :disabled="loading || saving" @change="onCoverToJpgChange" />
        <ImportNotificationsPanel v-if="importNotificationsAvailable" />
      </TabsContent>

      <TabsContent value="shelves" class="settings-tab-content">
        <ShelvesPanel />
        <IgnoredDirsPanel v-if="ignoredDirsAvailable" />
        <LanSharePanel v-if="lanShareAvailable" />
      </TabsContent>

      <TabsContent value="system" class="settings-tab-content">
        <LogRetentionPanel
          v-if="serverSettingsEditable"
          :value="logRetentionDays"
          :disabled="loading || saving"
          @change="onLogRetentionDaysChange"
        />
        <DemoStoragePanel v-if="wasmDemo" />
        <AboutPanel />
      </TabsContent>
    </TabsRoot>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, provide } from 'vue';
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui';
import AboutPanel from '@/features/settings/components/AboutPanel.vue';
import CoverPanel from '@/features/settings/components/CoverPanel.vue';
import DemoStoragePanel from '@/features/settings/components/DemoStoragePanel.vue';
import DeviceNsfwPanel from '@/features/settings/components/DeviceNsfwPanel.vue';
import EpubImportPanel from '@/features/settings/components/EpubImportPanel.vue';
import IgnoredDirsPanel from '@/features/settings/components/IgnoredDirsPanel.vue';
import ImportNotificationsPanel from '@/features/settings/components/ImportNotificationsPanel.vue';
import LanSharePanel from '@/features/settings/components/LanSharePanel.vue';
import LanguagePanel from '@/features/settings/components/LanguagePanel.vue';
import LogRetentionPanel from '@/features/settings/components/LogRetentionPanel.vue';
import NsfwPanel from '@/features/settings/components/NsfwPanel.vue';
import PageTurnPanel from '@/features/settings/components/PageTurnPanel.vue';
import PdfOpenPanel from '@/features/settings/components/PdfOpenPanel.vue';
import ReadHistoryPanel from '@/features/settings/components/ReadHistoryPanel.vue';
import ReaderLaunchPanel from '@/features/settings/components/ReaderLaunchPanel.vue';
import ShelvesPanel from '@/features/settings/components/ShelvesPanel.vue';
import ThemePanel from '@/features/settings/components/ThemePanel.vue';
import { spoilerScopeKey } from '@/components/spoilerScope';
import { hasDesktopLANShareBinding } from '@/api/desktop';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import { isMobileRuntime } from '@/providers';
import { useDeviceNsfwPreference } from '@/composables/useDeviceNsfwPreference';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useI18n } from '@/i18n';
import { useServerSettingsForm } from '@/features/settings/composables/useServerSettingsForm';
import { useSettingsTabs } from '@/features/settings/composables/useSettingsTabs';
import { isWasmDemo } from '@/features/settings/composables/useDemoStoragePersistence';

const { t } = useI18n();
const { serverSettingsEditable } = useWriteAccess();
const wasmDemo = isWasmDemo();
const lanShareAvailable = hasDesktopLANShareBinding();
const ignoredDirsAvailable = computed(() => serverSettingsEditable.value && !isMobileRuntime());
const importNotificationsAvailable = getPlatformCapabilities().notifyImportFinished !== undefined;
const pdfOpenAvailable = getPlatformCapabilities().openSourceExternally !== undefined;
const { activeSettingsTab } = useSettingsTabs(serverSettingsEditable);
provide(spoilerScopeKey, activeSettingsTab);
const { showNsfw: showNsfwOnDevice, setShowNsfw: setShowNsfwOnDevice } = useDeviceNsfwPreference();

const {
  loading,
  saving,
  error,
  loadFailed,
  coverToJpg,
  showNsfw,
  logRetentionDays,
  readHistoryLimit,
  readerLaunchMode,
  epubPreset,
  epubIncludeDescription,
  epubImportError,
  loadSettings,
  onCoverToJpgChange,
  onShowNsfwChange,
  onLogRetentionDaysChange,
  onReadHistoryLimitChange,
  onReaderLaunchModeChange,
  onEpubPresetChange,
  onSaveEpubImportStrategy
} = useServerSettingsForm({ serverSettingsEditable });

useDocumentTitle(() => [t('settings.title'), t('app.name')]);

onMounted(() => {
  void loadSettings();
});
</script>

<style scoped src="../styles/settings-form.css"></style>

<style scoped>
.settings-page {
  display: grid;
  gap: 16px;
  max-width: 760px;
}

.settings-header {
  align-items: flex-start;
  display: flex;
  gap: 16px;
  justify-content: space-between;
}

.settings-header h2 {
  font-family: var(--font-display);
  margin: 0;
}

.settings-header p {
  color: var(--text-secondary);
  margin: 6px 0 0;
}

.settings-tabs {
  display: grid;
  gap: 16px;
}

.settings-tabs-list {
  border-bottom: 1px solid var(--border);
  display: flex;
  /* Wraps rather than widening the page when the tabs outgrow it. */
  flex-wrap: wrap;
  gap: 4px;
}

.settings-tab-trigger {
  background: transparent;
  border: 1px solid transparent;
  border-bottom: none;
  border-radius: 8px 8px 0 0;
  color: var(--text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: -1px;
  padding: 8px 14px;
}

.settings-tab-trigger:hover {
  color: var(--text);
}

.settings-tab-trigger[data-state='active'] {
  background: var(--surface);
  border-color: var(--border);
  color: var(--text);
}

.settings-tab-content {
  display: grid;
  gap: 16px;
}

/* Reka keeps every tab panel in the DOM and only marks the inactive ones with
   `hidden`. An author rule outranks the user-agent `[hidden]` default, so the
   rule above would keep those panels as grid items and each one's 16px gap
   would push the active panel further down the further right its tab sits.
   With `unmount-on-hide` off the inactive panels also hold their content, so
   without this rule they would render in full rather than merely take up
   space. */
.settings-tab-content[hidden] {
  display: none;
}
</style>
