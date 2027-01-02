<template>
  <section ref="root" class="spine-tier" :data-tier-path="tier.path">
    <header class="spine-tier-header">
      <h3 class="spine-tier-heading">
        <button type="button" class="spine-tier-toggle" :aria-expanded="!tier.collapsed" :title="label" @click="emit('toggle')">
          <Icon name="chevron-down" class="spine-tier-chevron" />
          <span class="spine-tier-name">{{ label }}</span>
          <span class="spine-tier-count">{{ t('bookCollection.booksCount', { count: tier.total }) }}</span>
        </button>
      </h3>
      <button
        type="button"
        class="spine-tier-open"
        :aria-label="t('library.spineTiers.openFolder', { folder: label })"
        @click="emit('open-folder')"
      >
        {{ t('library.spineTiers.seeAll') }}
      </button>
    </header>
    <template v-if="!tier.collapsed">
      <BookSpineView v-if="visible" v-bind="$attrs" row :books="tier.books" :char-counts="charCounts">
        <template v-if="tier.total > tier.books.length" #end>
          <button type="button" class="spine-tier-more" @click="emit('open-folder')">
            {{ t('library.spineTiers.more', { count: tier.total - tier.books.length }) }}
          </button>
        </template>
      </BookSpineView>
      <div v-else class="spine-tier-placeholder"></div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import BookSpineView from '@/components/BookSpineView.vue';
import Icon from '@/components/Icon.vue';
import type { SpineTier } from '@/features/library/composables/useSpineTiers';
import { useI18n } from '@/i18n';
import { folderPathLabel, normalizeFolderPath } from '@/utils/folders';

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  tier: SpineTier;
  charCounts: ReadonlyMap<string, number | undefined>;
}>();
const emit = defineEmits<{ toggle: []; 'open-folder': [] }>();

const { t } = useI18n();
const label = computed(() => folderPathLabel(normalizeFolderPath(props.tier.path)));

const root = ref<HTMLElement | null>(null);
const visible = ref(typeof IntersectionObserver === 'undefined');
let observer: IntersectionObserver | null = null;

onMounted(() => {
  if (visible.value || !root.value) return;
  observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    visible.value = true;
    observer?.disconnect();
  }, { rootMargin: '300px 0px' });
  observer.observe(root.value);
});

onBeforeUnmount(() => observer?.disconnect());
</script>

<style scoped>
.spine-tier { min-width: 0; }

.spine-tier-header {
  align-items: center;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.spine-tier-heading {
  flex: 1 1 auto;
  font-size: inherit;
  margin: 0;
  min-width: 0;
}

.spine-tier-toggle,
.spine-tier-open {
  background: transparent;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
  font: inherit;
  min-height: 36px;
  padding: 4px 6px;
}

.spine-tier-toggle {
  align-items: center;
  color: var(--text);
  display: flex;
  gap: 8px;
  max-width: 100%;
  text-align: start;
}

.spine-tier-open {
  color: var(--accent-text);
  flex: none;
  font-size: 14px;
}

.spine-tier-toggle:hover,
.spine-tier-open:hover { background: var(--surface-subtle); }

.spine-tier-chevron {
  color: var(--muted);
  flex: none;
  height: 16px;
  transition: transform var(--motion-fast) var(--ease-standard);
  width: 16px;
}

.spine-tier-toggle[aria-expanded='false'] .spine-tier-chevron { transform: rotate(-90deg); }

.spine-tier-name {
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 600;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.spine-tier-count {
  color: var(--text-secondary);
  flex: none;
  font-size: 13px;
  font-weight: 400;
}

.spine-tier-placeholder { height: 270px; }

.spine-tier-more {
  align-self: flex-start;
  background: var(--surface-subtle);
  border: 1px dashed var(--border-strong);
  border-radius: 6px;
  color: var(--accent-text);
  cursor: pointer;
  font: inherit;
  font-size: 14px;
  height: 196px;
  margin: 40px 6px 0;
  padding: 0 14px;
}
</style>
