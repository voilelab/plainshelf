<template>
  <section class="recent-reading">
    <div class="recent-reading-header">
      <h3 class="recent-reading-title">{{ t('dashboard.recentReading.title') }}</h3>
      <RouterLink v-if="items.length > 0" class="recent-reading-all" to="/read-history">
        {{ t('dashboard.recentReading.viewAll') }}
      </RouterLink>
    </div>

    <div v-if="items.length === 0" class="recent-reading-empty">
      <p class="recent-reading-empty-text">{{ t('readHistory.empty') }}</p>
      <RouterLink class="button" to="/books">
        {{ t('dashboard.recentReading.browse') }}
      </RouterLink>
    </div>

    <ul v-else class="recent-reading-list">
      <li v-for="item in items" :key="item.book.id" class="recent-reading-item">
        <RouterLink v-slot="{ href }" custom :to="readerRoutePath(item.book.id)">
          <a class="recent-reading-card" :href="href" @click="onReaderLinkClick($event, item.book.id)">
            <BookCoverImg
              :book-id="item.book.id"
              :cover-url="item.book.cover_url"
              :alt="item.book.title"
              :series-index="item.book.series?.index"
              class="recent-reading-cover"
            />
            <div class="recent-reading-info">
              <p class="recent-reading-book-title" :title="item.book.title">{{ item.book.title }}</p>
              <p v-if="item.book.authors.length > 0" class="recent-reading-authors">
                {{ item.book.authors.join(', ') }}
              </p>

              <div
                v-if="item.percent !== null"
                class="recent-reading-progress"
                role="progressbar"
                :aria-valuenow="item.percent"
                aria-valuemin="0"
                aria-valuemax="100"
              >
                <div class="recent-reading-progress-track">
                  <div class="recent-reading-progress-fill" :style="{ width: `${item.percent}%` }" />
                </div>
                <span class="recent-reading-progress-value">{{ item.percent }}%</span>
              </div>

              <p v-if="item.lastReadAt !== null" class="recent-reading-time">
                {{ formatRelativeTime(item.lastReadAt, locale, now) }}
              </p>
            </div>
          </a>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import BookCoverImg from '@/components/BookCoverImg.vue';
import { formatRelativeTime } from '@/utils/date';
import { useI18n } from '@/i18n';
import { readerRoutePath, useReaderLaunch } from '@/composables/useReaderLaunch';
import type { RecentReadingItem } from '@/features/dashboard/composables/useDashboardData';

defineProps<{
  items: RecentReadingItem[];
}>();

const { t, locale } = useI18n();

const { onReaderLinkClick } = useReaderLaunch();

const now = Date.now();
</script>

<style scoped>
.recent-reading {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.recent-reading-header {
  align-items: center;
  display: flex;
  justify-content: space-between;
}

.recent-reading-title {
  color: var(--text);
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  margin: 0;
}

.recent-reading-all {
  color: var(--accent-text);
  font-size: 14px;
}

.recent-reading-empty {
  align-items: flex-start;
  color: var(--muted);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.recent-reading-empty-text {
  font-size: 13px;
  margin: 0;
}

.recent-reading-list {
  display: grid;
  gap: 18px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.recent-reading-item {
  min-width: 0;
}

.recent-reading-card {
  align-items: center;
  background: var(--card-tint-1);
  border-radius: 14px;
  box-sizing: border-box;
  color: inherit;
  display: flex;
  gap: 18px;
  height: 100%;
  padding: 14px 16px;
  text-decoration: none;
}

.recent-reading-item:nth-child(3n + 2) .recent-reading-card {
  background: var(--card-tint-2);
}

.recent-reading-item:nth-child(3n) .recent-reading-card {
  background: var(--card-tint-3);
}

.recent-reading-card:hover {
  box-shadow: inset 0 0 0 1px var(--accent-outline);
}

.recent-reading-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.recent-reading-cover {
  aspect-ratio: 2 / 3;
  background: var(--surface-sunken);
  border-radius: 6px;
  flex: none;
  font-size: 9px;
  object-fit: contain;
  width: 72px;
}

.recent-reading-info {
  display: grid;
  flex: 1;
  gap: 4px;
  min-width: 0;
}

.recent-reading-book-title {
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  color: var(--text);
  display: -webkit-box;
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.35;
  margin: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.recent-reading-authors {
  color: var(--text-secondary);
  font-size: 13px;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recent-reading-progress {
  align-items: center;
  display: flex;
  gap: 10px;
  margin-top: 8px;
}

.recent-reading-progress-track {
  background: var(--border);
  border-radius: 999px;
  flex: 1 1 auto;
  height: 5px;
  overflow: hidden;
}

.recent-reading-progress-fill {
  background: var(--accent);
  height: 100%;
}

.recent-reading-progress-value {
  color: var(--text-secondary);
  flex: 0 0 auto;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.recent-reading-time {
  color: var(--text-secondary);
  font-size: 12px;
  margin: 0;
}

@media (max-width: 1000px) {
  .recent-reading-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .recent-reading-list {
    display: flex;
    gap: 12px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
  }

  .recent-reading-item {
    flex: 0 0 min(280px, 82%);
    scroll-snap-align: start;
  }
}
</style>
