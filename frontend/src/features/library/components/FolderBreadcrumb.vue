<template>
  <nav class="folder-breadcrumb" :aria-label="t('bookDetail.folderPath')">
    <template v-for="(item, index) in breadcrumbItems" :key="`${item.path}-${index}`">
      <RouterLink class="breadcrumb-item" :to="item.to">
        <FolderIcon v-if="item.path" :icon="folderMeta[item.path]?.icon" />
        {{ item.label }}
      </RouterLink>
      <span v-if="index < breadcrumbItems.length - 1" class="breadcrumb-separator" aria-hidden="true">
        /
      </span>
    </template>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import FolderIcon from '@/components/FolderIcon.vue';
import { useFolderStore } from '@/composables/useFolderStore';
import { booksRouteForFolderPath, normalizeFolderInput } from '@/utils/folders';
import { useI18n } from '@/i18n';

const { t } = useI18n();
const { folderMeta } = useFolderStore();

const props = defineProps<{
  folders?: string | string[] | null;
}>();

interface BreadcrumbItem {
  label: string;
  path: string;
  to: RouteLocationRaw;
}

const breadcrumbItems = computed<BreadcrumbItem[]>(() => {
  const segments = normalizeFolderInput(props.folders);
  const items: BreadcrumbItem[] = [
    {
      label: t('bookDetail.root'),
      path: '',
      to: booksRouteForFolderPath('')
    }
  ];

  for (let i = 0; i < segments.length; i += 1) {
    const folderPath = segments.slice(0, i + 1).join('/');
    items.push({
      label: segments[i],
      path: folderPath,
      to: booksRouteForFolderPath(folderPath)
    });
  }

  return items;
});
</script>

<style scoped>
.folder-breadcrumb {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--content-ink-soft, color-mix(in srgb, var(--text) 58%, var(--surface)));
}

.breadcrumb-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--border) 72%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--surface) 76%, transparent);
  color: inherit;
  font-weight: 600;
  letter-spacing: 0.01em;
  cursor: pointer;
  text-decoration: none;
  transition:
    background-color var(--motion-slow) var(--ease-standard),
    border-color var(--motion-slow) var(--ease-standard),
    color var(--motion-slow) var(--ease-standard);
}

.breadcrumb-item:hover {
  background: var(--surface);
  border-color: color-mix(in srgb, var(--accent) 20%, var(--border));
  color: color-mix(in srgb, var(--text) 72%, var(--surface));
}

.breadcrumb-separator {
  opacity: 0.48;
  font-weight: 700;
}

@media (max-width: 768px) {
  .breadcrumb-item {
    min-height: 44px;
  }
}
</style>
