<template>
  <section class="sidebar-section" :aria-label="t('layout.shelf.label')">
    <SelectRoot
      :model-value="picker.value.value"
      :disabled="picker.disabled.value"
      @update:model-value="onShelfSelect"
    >
      <SelectTrigger class="button sidebar-shelf-select" :aria-label="t('layout.shelf.label')">
        <span class="sidebar-shelf-name">
          <SelectValue :placeholder="picker.placeholder.value" />
          <span v-if="selectedOrigin" class="sidebar-shelf-origin" :title="selectedOrigin">{{ selectedOrigin }}</span>
        </span>
        <span v-if="selected" class="sidebar-shelf-status">
          {{ t(writesEnabled ? 'layout.shelf.editable' : 'layout.shelf.readOnly') }}
        </span>
        <Icon class="sidebar-shelf-chevron" name="chevron-down" />
      </SelectTrigger>
      <SelectPortal>
        <SelectContent class="reka-menu" position="popper" align="start" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
          <SelectViewport>
            <SelectItem v-for="item in picker.items.value" :key="item.id" class="reka-menu-item" :value="item.id">
              <SelectItemText>{{ item.name }}</SelectItemText>
              <span v-if="item.typeLabel" class="sidebar-shelf-type">{{ item.typeLabel }}</span>
              <span v-if="item.originLabel" class="sidebar-shelf-origin" :title="item.originLabel">
                {{ item.originLabel }}
              </span>
            </SelectItem>
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
    <RouterLink v-if="manageTo" :to="manageTo" class="sidebar-shelf-manage">
      {{ t('layout.shelf.manage') }}
    </RouterLink>
    <p v-if="picker.error.value" class="sidebar-error" role="alert">{{ picker.error.value }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, type RouteLocationRaw } from 'vue-router';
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
import Icon from '@/components/Icon.vue';
import { useWriteAccess } from '@/composables/useWriteAccess';
import { useI18n } from '@/i18n';
import type { ShelfPicker } from '@/types/shelfPicker';
import { SELECT_SAFE_AREA_PADDING } from '@/utils/safeArea';

const props = defineProps<{ picker: ShelfPicker }>();

const { t } = useI18n();
const route = useRoute();

const { writesEnabled } = useWriteAccess();

const selected = computed(() =>
  props.picker.items.value.find((item) => item.id === props.picker.value.value)
);
const selectedOrigin = computed(() => selected.value?.originLabel);

const manageTo = computed<RouteLocationRaw | null>(() => {
  const to = props.picker.manageTo;
  if (!to || typeof to === 'string') {
    return to;
  }
  return { ...to, query: { ...route.query, ...(to.query ?? {}) } };
});

async function onShelfSelect(value: AcceptableValue): Promise<void> {
  if (typeof value !== 'string') {
    return;
  }

  const nextID = value.trim();
  if (!nextID || nextID === props.picker.value.value) {
    return;
  }

  await props.picker.select(nextID);
}
</script>

<style scoped>
.sidebar-shelf-select {
  align-items: center;
  background: var(--surface);
  border-radius: 9px;
  display: flex;
  font-weight: 500;
  gap: 8px;
  min-height: 38px;
  padding: 4px 11px;
  text-align: left;
  width: 100%;
}

.sidebar-shelf-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-shelf-status {
  color: var(--text-subtle);
  flex: none;
  font-size: 12px;
  font-weight: 400;
}

.sidebar-shelf-chevron {
  flex: none;
  height: 15px;
  width: 15px;
}

.sidebar-shelf-type {
  color: var(--text-secondary);
  font-size: 11px;
  margin-left: auto;
  padding-left: 8px;
}

.sidebar-shelf-origin {
  color: var(--text-secondary);
  display: block;
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-shelf-manage {
  color: var(--text-secondary);
  display: inline-block;
  font-size: 12px;
  margin: 8px 10px 0;
}

.sidebar-error {
  color: var(--danger-text);
  font-size: 12px;
  line-height: 1.4;
  margin: 8px 8px 0;
}
</style>
