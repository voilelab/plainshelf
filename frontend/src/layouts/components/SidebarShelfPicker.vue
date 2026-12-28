<template>
  <section class="sidebar-section" :aria-label="t('layout.shelf.label')">
    <label class="sidebar-shelf-label">
      <span class="sidebar-section-title">{{ t('layout.shelf.label') }}</span>
      <SelectRoot
        :model-value="picker.value.value"
        :disabled="picker.disabled.value"
        @update:model-value="onShelfSelect"
      >
        <SelectTrigger class="button sidebar-shelf-select">
          <SelectValue :placeholder="picker.placeholder.value" />
          <span v-if="selectedOrigin" class="sidebar-shelf-origin" :title="selectedOrigin">{{ selectedOrigin }}</span>
        </SelectTrigger>
        <SelectPortal>
          <SelectContent class="reka-menu" position="popper" align="start" :side-offset="6">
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
    </label>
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
import { useI18n } from '@/i18n';
import type { ShelfPicker } from '@/types/shelfPicker';

const props = defineProps<{ picker: ShelfPicker }>();

const { t } = useI18n();
const route = useRoute();

const selectedOrigin = computed(
  () => props.picker.items.value.find((item) => item.id === props.picker.value.value)?.originLabel
);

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
.sidebar-shelf-label {
  align-items: center;
  display: flex;
  gap: 8px;
  padding: 4px 8px;
}

.sidebar-shelf-select {
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text);
  flex: 1;
  font-size: 13px;
  min-height: 30px;
  min-width: 0;
  padding: 0 6px;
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
  font-size: 12px;
  margin-top: 6px;
}

.sidebar-error {
  color: var(--danger-text);
  font-size: 12px;
  line-height: 1.4;
  margin: 8px 8px 0;
}
</style>
