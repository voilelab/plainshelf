<template>
  <BaseDialog :open="open" :title="t('reader.search.open')" @close="emit('close')">
    <DialogFrame
      class="reading-surface reader-search-dialog"
      :data-reader-theme="theme"
      :title="t('reader.search.open')"
      size="md"
      :close-label="t('reader.search.close')"
      @close="emit('close')"
      @keydown="onKeydown"
    >
      <template #title>
        <input
          ref="inputRef"
          v-model="query"
          class="input reader-search-input"
          type="text"
          enterkeyhint="search"
          autocomplete="off"
          :aria-label="t('reader.search.label')"
          :placeholder="t('reader.search.placeholder')"
          @keydown.enter="onEnter"
        />
      </template>

      <p class="reader-search-status" role="status">{{ status }}</p>

      <div class="chapter-modal-list">
        <section v-for="group in groups" :key="group.sectionIndex" class="reader-search-group">
          <h3 v-if="sections.length > 1 && group.title">{{ group.title }}</h3>
          <button
            v-for="{ hit, index } in group.entries"
            :key="index"
            class="chapter-modal-item reader-search-hit"
            :class="{ active: index === current }"
            type="button"
            @click="emit('select', index)"
          >
            <span>{{ hit.before }}<mark>{{ hit.match }}</mark>{{ hit.after }}</span>
          </button>
        </section>
      </div>
    </DialogFrame>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import BaseDialog from '@/components/BaseDialog.vue';
import DialogFrame from '@/components/DialogFrame.vue';
import { MAX_SEARCH_HITS, type SearchMatchText } from '@/features/reader/utils/bookTextSearch';
import { isFindShortcut } from '@/features/reader/utils/readerKeys';
import type { ReaderTheme } from '@/features/reader/composables/useReaderSettings';
import { useI18n } from '@/i18n';

type ListedHit = SearchMatchText & { sectionIndex: number };

interface HitGroup {
  sectionIndex: number;
  title: string;
  entries: Array<{ hit: ListedHit; index: number }>;
}

const query = defineModel<string>('query', { required: true });

const props = defineProps<{
  open: boolean;
  theme: ReaderTheme;
  sections: { title: string }[];
  hits: ListedHit[];
  current: number | null;
  searching: boolean;
}>();

const emit = defineEmits<{
  close: [];
  select: [index: number];
}>();

const { t } = useI18n();
const inputRef = ref<HTMLInputElement | null>(null);

const status = computed(() => {
  if (!query.value.trim()) return t('reader.search.hint');
  if (props.hits.length >= MAX_SEARCH_HITS) return t('reader.search.limited', { count: MAX_SEARCH_HITS });
  if (props.searching) return t('reader.search.searching');
  if (props.hits.length === 0) return t('reader.search.none', { query: query.value.trim() });
  return t('reader.search.count', { count: props.hits.length });
});

const groups = computed(() => {
  const result: HitGroup[] = [];
  props.hits.forEach((hit, index) => {
    let group = result.at(-1);
    if (group?.sectionIndex !== hit.sectionIndex) {
      group = { sectionIndex: hit.sectionIndex, title: props.sections[hit.sectionIndex]?.title ?? '', entries: [] };
      result.push(group);
    }
    group.entries.push({ hit, index });
  });
  return result;
});

function onEnter(event: KeyboardEvent): void {
  if (!event.isComposing && props.hits.length > 0) emit('select', 0);
}

function onKeydown(event: KeyboardEvent): void {
  if (isFindShortcut(event)) {
    inputRef.value?.focus();
    inputRef.value?.select();
  }
}
</script>

<style scoped src="../styles/reader-modal.css"></style>
<style scoped>
.reader-search-group {
  display: grid;
  gap: 6px;
}

.reader-search-input {
  flex: 1;
  min-width: 0;
}

.reader-search-status {
  background: var(--surface);
  margin: 0;
  padding-bottom: 4px;
  position: sticky;
  top: -4px;
  color: var(--reader-muted);
  font-size: 0.88rem;
}

.reader-search-group h3 {
  margin: 10px 0 4px;
  color: var(--reader-heading);
  font-size: 0.92rem;
}

.reader-search-group:first-child h3 {
  margin-top: 0;
}

.reader-search-hit {
  overflow-wrap: anywhere;
  scroll-margin-top: 36px;
}

.reader-search-hit mark {
  background: var(--reader-mark);
  color: inherit;
}
</style>
