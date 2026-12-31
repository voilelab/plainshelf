<template>
  <div class="random-book">
    <div class="random-book-header">
      <h3 class="random-book-title">{{ t('dashboard.randomBook.title') }}</h3>
      <button
        type="button"
        class="button"
        :disabled="books.length <= 1"
        @click="shuffle"
      >
        {{ t('dashboard.randomBook.shuffle') }}
      </button>
    </div>

    <p v-if="!currentBook" class="random-book-empty">{{ t('dashboard.randomBook.empty') }}</p>
    <div v-else class="random-book-body">
      <BookCoverImg
        :book-id="currentBook.id"
        :cover-url="currentBook.cover_url"
        :alt="currentBook.title"
        :series-index="currentBook.series?.index"
        class="random-book-cover"
      />
      <div class="random-book-info">
        <p class="random-book-book-title">{{ currentBook.title }}</p>
        <p class="random-book-authors">{{ (currentBook.authors ?? []).join(', ') }}</p>
        <div class="random-book-actions">
          <RouterLink class="button" :to="`/books/${currentBook.id}`">
            {{ t('dashboard.randomBook.viewDetail') }}
          </RouterLink>
          <RouterLink v-if="isReadableFormat(currentBook.format)" v-slot="{ href }" custom :to="readerRoutePath(currentBook.id)">
            <a class="button primary" :href="href" @click="onReaderLinkClick($event, currentBook.id)">
              {{ t('dashboard.randomBook.readNow') }}
            </a>
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import BookCoverImg from '@/components/BookCoverImg.vue';
import { useI18n } from '@/i18n';
import { readerRoutePath, useReaderLaunch } from '@/composables/useReaderLaunch';
import type { Book } from '@/types/book';
import { isReadableFormat } from '@/types/source';

const props = withDefaults(
  defineProps<{
    books: Book[];
    startedIds?: Set<string>;
  }>(),
  { startedIds: () => new Set<string>() }
);

const { t } = useI18n();

const { onReaderLinkClick } = useReaderLaunch();

const currentId = ref<string | null>(null);

function unstartedOrAllBooks(): Book[] {
  const unstarted = props.books.filter((book) => !props.startedIds.has(book.id));
  return unstarted.length > 0 ? unstarted : props.books;
}

function pickRandomId(exclude?: string): string | null {
  if (props.books.length === 0) {
    return null;
  }
  const preferred = unstartedOrAllBooks();
  const candidatePools = [
    exclude ? preferred.filter((book) => book.id !== exclude) : preferred,
    exclude ? props.books.filter((book) => book.id !== exclude) : props.books,
    preferred
  ];
  const from = candidatePools.find((tier) => tier.length > 0) ?? props.books;
  const index = Math.floor(Math.random() * from.length);
  return from[index].id;
}

function shuffle(): void {
  currentId.value = pickRandomId(currentId.value ?? undefined);
}

watch(
  [() => props.books, () => props.startedIds],
  () => {
    if (props.books.length === 0) {
      currentId.value = null;
      return;
    }
    const current = currentId.value;
    const valid = current !== null && props.books.some((book) => book.id === current);
    const currentStarted = current !== null && props.startedIds.has(current);
    const hasUnstarted = props.books.some((book) => !props.startedIds.has(book.id));
    if (!valid || (currentStarted && hasUnstarted)) {
      currentId.value = pickRandomId();
    }
  },
  { immediate: true }
);

const currentBook = computed<Book | null>(
  () => props.books.find((book) => book.id === currentId.value) ?? null
);
</script>

<style scoped>
.random-book {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.random-book-header {
  align-items: center;
  display: flex;
  justify-content: space-between;
}

.random-book-title {
  color: var(--text);
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 700;
  margin: 0;
}

.random-book-empty {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
}

.random-book-body {
  display: flex;
  gap: 14px;
}

.random-book-cover {
  border-radius: 6px;
  background: var(--surface-sunken);
  flex: 0 0 auto;
  height: 140px;
  object-fit: contain;
  width: 96px;
}

.random-book-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.random-book-book-title {
  font-family: var(--font-display);
  color: var(--text);
  font-size: 16px;
  font-weight: 700;
  margin: 0;
}

.random-book-authors {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
}

.random-book-actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.random-book-actions .button {
  font-size: 13px;
  padding: 6px 10px;
}
</style>
