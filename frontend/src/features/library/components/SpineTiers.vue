<template>
  <div class="spine-tiers">
    <button type="button" class="spine-tiers-toggle-all" @click="emit('toggle-all')">
      {{ allCollapsed ? t('library.spineTiers.expandAll') : t('library.spineTiers.collapseAll') }}
    </button>
    <SpineTierSection
      v-for="tier in tiers"
      :key="tier.path"
      v-bind="$attrs"
      :tier="tier"
      :char-counts="charCounts"
      @toggle="emit('toggle', tier.path)"
      @open-folder="emit('open-folder', tier.path)"
    />
  </div>
</template>

<script setup lang="ts">
import SpineTierSection from '@/features/library/components/SpineTierSection.vue';
import type { SpineTier } from '@/features/library/composables/useSpineTiers';
import { useSpineCharCounts } from '@/composables/useSpineCharCounts';
import { useI18n } from '@/i18n';

defineOptions({ inheritAttrs: false });

const props = defineProps<{ tiers: SpineTier[]; allCollapsed: boolean }>();
const emit = defineEmits<{
  toggle: [path: string];
  'toggle-all': [];
  'open-folder': [path: string];
}>();

const { t } = useI18n();
const charCounts = useSpineCharCounts(() => props.tiers.flatMap((tier) => (tier.collapsed ? [] : tier.books)));
</script>

<style scoped>
.spine-tiers {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.spine-tiers-toggle-all {
  align-self: flex-end;
  background: transparent;
  border: 0;
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: 14px;
  min-height: 36px;
  padding: 4px 6px;
}

.spine-tiers-toggle-all:hover { background: var(--surface-subtle); }
</style>
