<template>
  <div class="series-page">
    <div v-if="loading || (!loaded && !error && !shelfUnreachable)" class="loading">
      {{ shelfInitializing ? t('bookCollection.shelfInitializing') : t('bookCollection.loadingBooks') }}
    </div>
    <div v-else-if="shelfUnreachable || error" class="error" role="alert">
      <p>{{ shelfUnreachable ? t('bookCollection.shelfUnreachable') : error }}</p>
      <button type="button" class="button" @click="fetchBooks()">{{ t('common.retry') }}</button>
    </div>
    <template v-else>
      <header class="series-header">
        <h2 class="series-title">{{ t('series.title') }}</h2>
        <p v-if="series.length > 0" class="series-count">{{ t('series.count', { count: series.length }) }}</p>
      </header>

      <EmptyState
        v-if="series.length === 0"
        icon="series"
        :title="t('series.emptyTitle')"
        :description="t('series.emptyDescription')"
      >
        <template #actions>
          <RouterLink class="button" :to="{ name: 'library' }">{{ t('series.goToLibrary') }}</RouterLink>
        </template>
      </EmptyState>

      <ul v-else class="series-list">
        <li v-for="entry in series" :key="entry.name">
          <RouterLink class="series-card panel" :to="seriesRoute(entry.name)">
            <div aria-hidden="true">
              <BookCoverImg
                class="series-cover"
                :book-id="entry.coverBook.id"
                :cover-url="entry.coverBook.cover_url"
                :alt="entry.name"
              />
            </div>
            <span class="series-body">
              <span class="series-name" :title="entry.name">{{ entry.name }}</span>
              <span class="series-books">{{ entry.count === 1 ? t('series.bookCountOne') : t('series.bookCountMany', { count: entry.count }) }}</span>
            </span>
          </RouterLink>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import BookCoverImg from '@/components/BookCoverImg.vue';
import EmptyState from '@/components/EmptyState.vue';
import { summarizeSeries } from '@/utils/series';
import { useBookStore } from '@/composables/useBookStore';
import { useDocumentTitle } from '@/composables/useDocumentTitle';
import { useI18n } from '@/i18n';

const { t } = useI18n();
const { books, loaded, loading, error, shelfInitializing, shelfUnreachable, fetchBooks } = useBookStore();

const series = computed(() => summarizeSeries(books.value));

useDocumentTitle(() => [t('series.title'), t('app.name')]);

function seriesRoute(name: string) {
  return { name: 'series-detail', params: { name } };
}
</script>

<style scoped>
.series-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.series-title {
  font-family: var(--font-display);
  margin: 0;
}

.series-count {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.series-list {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.series-card {
  color: var(--text);
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100%;
  overflow: hidden;
  text-decoration: none;
  transition:
    border-color var(--motion-fast) var(--ease-standard),
    box-shadow var(--motion-fast) var(--ease-standard),
    transform var(--motion-fast) var(--ease-standard);
}

.series-card:hover {
  border-color: var(--border-strong);
  box-shadow: 0 10px 26px rgb(var(--shadow-rgb) / 0.08);
  transform: translateY(-2px);
}

.series-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.series-cover {
  aspect-ratio: 2 / 3;
  background: var(--surface-sunken);
  display: block;
  object-fit: contain;
  width: 100%;
}

.series-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
}

.series-name {
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  display: -webkit-box;
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.35;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.series-books {
  color: var(--muted);
  font-size: 13px;
  margin-top: auto;
}

@media (max-width: 560px) {
  .series-list {
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  }
}
</style>
