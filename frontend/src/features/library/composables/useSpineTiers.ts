import { computed, ref, watch, type Ref } from 'vue';
import { getPreference, setPreference } from '@/storage/preferences';
import type { Book } from '@/types/book';
import type { FolderMetadata } from '@/utils/folders';
import { groupBooksByFolder } from '@/utils/spineTiers';

const SPINE_TIER_LIMIT = 30;

const COLLAPSED_TIERS_STORAGE_KEY = 'plainshelf.books.collapsedTiers';

export interface SpineTier {
  path: string;
  total: number;
  books: Book[];
  collapsed: boolean;
}

interface UseSpineTiersOptions {
  active: Ref<boolean>;
  books: Ref<Book[]>;
  folderMetadata: Ref<FolderMetadata>;
  shelfId: Ref<string>;
}

function storageKey(shelfId: string): string {
  return `${COLLAPSED_TIERS_STORAGE_KEY}.${shelfId}`;
}

function loadCollapsed(shelfId: string): Set<string> {
  try {
    const stored: unknown = JSON.parse(getPreference(storageKey(shelfId)) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter((path) => typeof path === 'string') : []);
  } catch {
    return new Set();
  }
}

export function useSpineTiers({ active, books, folderMetadata, shelfId }: UseSpineTiersOptions) {
  const collapsed = ref(loadCollapsed(shelfId.value));
  watch(shelfId, (id) => {
    collapsed.value = loadCollapsed(id);
  });

  const tiers = computed<SpineTier[]>(() => {
    if (!active.value) return [];
    return groupBooksByFolder(books.value, folderMetadata.value).map((tier) => ({
      path: tier.path,
      total: tier.books.length,
      books: tier.books.slice(0, SPINE_TIER_LIMIT),
      collapsed: collapsed.value.has(tier.path)
    }));
  });
  const shownBooks = computed(() => tiers.value.flatMap((tier) => (tier.collapsed ? [] : tier.books)));
  const allCollapsed = computed(() => tiers.value.length > 0 && tiers.value.every((tier) => tier.collapsed));

  function setCollapsed(paths: string[], value: boolean): void {
    const next = new Set(collapsed.value);
    for (const path of paths) {
      if (value) next.add(path);
      else next.delete(path);
    }
    collapsed.value = next;
    setPreference(storageKey(shelfId.value), next.size > 0 ? JSON.stringify([...next]) : null);
  }

  function toggleTier(path: string): void {
    setCollapsed([path], !collapsed.value.has(path));
  }

  function toggleAllTiers(): void {
    setCollapsed(tiers.value.map((tier) => tier.path), !allCollapsed.value);
  }

  return { tiers, shownBooks, allCollapsed, toggleTier, toggleAllTiers };
}
