<template>
  <BaseDialog
    :open="open"
    :title="t('mobileShelfForm.pcloud.picker.title')"
    :described-by="descriptionId"
    @close="emit('close')"
  >
    <DialogFrame :title="t('mobileShelfForm.pcloud.picker.title')" @close="emit('close')">
      <nav class="pcloud-picker-crumbs" :aria-label="t('mobileShelfForm.pcloud.picker.breadcrumbLabel')">
        <button type="button" class="pcloud-picker-crumb" @click="goTo(-1)">
          {{ t('mobileShelfForm.pcloud.picker.rootLabel') }}
        </button>
        <template v-for="(level, index) in trail" :key="level.folderid">
          <span class="pcloud-picker-crumb-separator" aria-hidden="true">›</span>
          <button
            type="button"
            class="pcloud-picker-crumb"
            :aria-current="index === trail.length - 1 ? 'true' : undefined"
            @click="goTo(index)"
          >
            {{ level.name }}
          </button>
        </template>
      </nav>

      <p v-if="notice" class="pcloud-picker-notice" role="status">{{ notice }}</p>

      <div class="pcloud-picker-list">
        <button
          v-if="trail.length > 0"
          type="button"
          class="pcloud-picker-row pcloud-picker-up"
          @click="goTo(trail.length - 2)"
        >
          {{ t('mobileShelfForm.pcloud.picker.up') }}
        </button>

        <p v-if="loading" class="pcloud-picker-note" role="status">
          {{ t('mobileShelfForm.pcloud.picker.loading') }}
        </p>

        <template v-else-if="!error">
          <button
            v-for="folder in folders"
            :key="folder.folderid"
            type="button"
            class="pcloud-picker-row"
            @click="enter(folder)"
          >
            <span class="pcloud-picker-row-name">{{ folder.name }}</span>
            <span class="pcloud-picker-row-chevron" aria-hidden="true">›</span>
          </button>

          <p v-if="folders.length === 0" class="pcloud-picker-note">
            {{ t('mobileShelfForm.pcloud.picker.empty') }}
          </p>
        </template>

        <template v-else>
          <p class="pcloud-picker-error" role="alert">{{ error }}</p>
          <button type="button" class="button" @click="retry">
            {{ t('mobileShelfForm.pcloud.picker.retry') }}
          </button>
        </template>
      </div>

      <template #footer>
        <div class="pcloud-picker-selection">
          <p :id="descriptionId" class="pcloud-picker-path">
            {{ t('mobileShelfForm.pcloud.picker.currentPath', { path: currentPath }) }}
          </p>
          <p class="pcloud-picker-verdict" :class="{ 'is-shelf': isShelf }" role="status">
            {{
              isShelf
                ? t('mobileShelfForm.pcloud.picker.isShelf')
                : t('mobileShelfForm.pcloud.picker.notShelf')
            }}
          </p>
        </div>
        <button type="button" class="button" @click="emit('close')">
          {{ t('mobileShelfForm.pcloud.picker.cancel') }}
        </button>
        <button
          type="button"
          class="button primary"
          :disabled="!isShelf || loading"
          @click="emit('select', currentPath)"
        >
          {{ t('mobileShelfForm.pcloud.picker.confirm') }}
        </button>
      </template>
    </DialogFrame>
  </BaseDialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, useId, watch } from 'vue';

import BaseDialog from '@/components/BaseDialog.vue';
import DialogFrame from '@/components/DialogFrame.vue';
import { useI18n } from '@/i18n';
import { usePCloudFolderBrowser } from '@/features/mobile/composables/usePCloudFolderBrowser';
import { pcloudFolderClient } from '@/features/mobile/utils/pcloudSetup';

const props = defineProps<{
  open: boolean;
  host: string;
  accessToken: string;
  initialPath: string;
}>();

const emit = defineEmits<{
  (event: 'select', path: string): void;
  (event: 'close'): void;
}>();

const { t } = useI18n();

const descriptionId = `pcloud-picker-path-${useId()}`;

const {
  trail,
  folders,
  currentPath,
  isShelf,
  loading,
  error,
  notice,
  open: openAt,
  enter,
  goTo,
  retry,
  close
} = usePCloudFolderBrowser(() => pcloudFolderClient(props.host, props.accessToken));

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void openAt(props.initialPath);
      return;
    }
    close();
  },
  { immediate: true }
);

onBeforeUnmount(close);
</script>

<style scoped>
.pcloud-picker-crumbs {
  align-items: center;
  display: flex;
  background: var(--surface);
  gap: 4px;
  overflow-x: auto;
  position: sticky;
  top: -4px;
  white-space: nowrap;
}

.pcloud-picker-crumb {
  background: transparent;
  border: 0;
  border-radius: 6px;
  color: var(--accent);
  cursor: pointer;
  font-size: 13px;
  padding: 4px 6px;
}

.pcloud-picker-crumb[aria-current='true'] {
  color: inherit;
  font-weight: 600;
}

.pcloud-picker-crumb-separator {
  color: var(--muted);
  font-size: 13px;
}

.pcloud-picker-notice {
  color: var(--muted);
  font-size: 12px;
}

.pcloud-picker-list {
  border: 1px solid var(--border);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-height: 96px;
  padding: 6px;
}

.pcloud-picker-row {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  gap: 8px;
  justify-content: space-between;
  /* Comfortably tappable on a phone. */
  min-height: 44px;
  padding: 8px 10px;
  text-align: left;
  width: 100%;
}

.pcloud-picker-row:hover {
  background: rgb(var(--accent-rgb) / 0.08);
}

.pcloud-picker-up {
  color: var(--muted);
}

.pcloud-picker-row-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pcloud-picker-row-chevron {
  color: var(--muted);
}

.pcloud-picker-note {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
  padding: 8px 10px;
}

.pcloud-picker-error {
  color: var(--danger);
  font-size: 13px;
  margin: 0;
  padding: 8px 10px;
}

.pcloud-picker-selection {
  display: grid;
  flex: 1 0 100%;
  gap: 4px;
}

.pcloud-picker-path {
  font-size: 13px;
  margin: 0;
  overflow-wrap: anywhere;
}

.pcloud-picker-verdict {
  color: var(--muted);
  font-size: 12px;
  margin: 0;
}

.pcloud-picker-verdict.is-shelf {
  color: var(--accent);
}
</style>
