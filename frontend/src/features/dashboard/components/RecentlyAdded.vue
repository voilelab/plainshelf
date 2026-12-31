<template>
  <section v-if="books.length > 0" class="recently-added">
    <div class="recently-added-header">
      <h3 class="recently-added-title">{{ t('dashboard.recentlyAdded.title') }}</h3>
      <RouterLink class="recently-added-all" :to="viewAllTo">
        {{ t('dashboard.recentlyAdded.viewAll') }}
      </RouterLink>
    </div>

    <ul class="recently-added-list">
      <li v-for="book in books" :key="book.id" class="recently-added-item">
        <RouterLink class="recently-added-card" :to="`/books/${book.id}`">
          <BookCoverImg
            :book-id="book.id"
            :cover-url="book.cover_url"
            :alt="book.title"
            :series-index="book.series?.index"
            class="recently-added-cover"
          />
          <p class="recently-added-book-title" :title="book.title">{{ book.title }}</p>
          <p v-if="book.authors.length > 0" class="recently-added-authors">{{ book.authors.join(', ') }}</p>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';
import BookCoverImg from '@/components/BookCoverImg.vue';
import { useI18n } from '@/i18n';
import type { Book } from '@/types/book';

defineProps<{
  books: Book[];
}>();

const { t } = useI18n();

const viewAllTo: RouteLocationRaw = {
  path: '/books',
  query: { sort: 'created_at', order: 'desc' }
};
</script>

<style scoped>
.recently-added {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.recently-added-header {
  align-items: center;
  display: flex;
  justify-content: space-between;
}

.recently-added-title {
  color: var(--text);
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  margin: 0;
}

.recently-added-all {
  color: var(--accent-text);
  font-size: 14px;
}

.recently-added-list {
  display: grid;
  gap: 20px;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.recently-added-item {
  min-width: 0;
}

.recently-added-card {
  color: inherit;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  text-decoration: none;
}

.recently-added-cover {
  aspect-ratio: 2 / 3;
  background: var(--surface-sunken);
  border-radius: 6px;
  box-shadow:
    0 4px 9px rgb(var(--shadow-rgb) / 0.125),
    0 1px 2px rgb(var(--shadow-rgb) / 0.145);
  object-fit: contain;
  width: 100%;
}

.recently-added-book-title {
  font-family: var(--font-display);
  color: var(--text);
  font-size: 16px;
  font-weight: 600;
  margin: 4px 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recently-added-authors {
  color: var(--muted);
  font-size: 13px;
  margin: -2px 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 768px) {
  .recently-added-list {
    gap: 18px 14px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .recently-added-book-title {
    font-size: 14px;
  }
}
</style>
