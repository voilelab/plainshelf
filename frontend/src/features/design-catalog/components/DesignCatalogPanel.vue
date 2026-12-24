<template>
  <div class="catalog-panel reading-surface" :data-reader-theme="theme">
    <h1 class="catalog-heading">{{ theme }}</h1>

    <section class="catalog-section" data-catalog="colors">
      <h2 class="catalog-heading">Color tokens</h2>
      <ul class="catalog-swatches">
        <li v-for="color in colors" :key="color.name" class="catalog-swatch">
          <span class="catalog-swatch-paint" :style="{ background: color.paint }"></span>
          <code class="meta">{{ color.name }}</code>
        </li>
      </ul>
    </section>

    <section class="catalog-section" data-catalog="type">
      <h2 class="catalog-heading">Font sizes</h2>
      <p v-for="size in fontSizes" :key="size" class="catalog-type" :style="{ fontSize: size }">
        <span>{{ size }} interface</span>
        <span class="catalog-display">{{ size }} display</span>
      </p>
    </section>

    <section class="catalog-section" data-catalog="buttons">
      <h2 class="catalog-heading">Buttons</h2>
      <div class="catalog-row">
        <button type="button" class="button">Default</button>
        <button type="button" class="button primary">Primary</button>
        <button type="button" class="button danger">Danger</button>
        <button type="button" class="button" disabled>Disabled</button>
      </div>
    </section>

    <section class="catalog-section" data-catalog="switch">
      <h2 class="catalog-heading">BaseSwitch</h2>
      <div class="catalog-row">
        <BaseSwitch :model-value="false" aria-label="Off" />
        <BaseSwitch :model-value="true" aria-label="On" />
        <BaseSwitch :model-value="false" disabled aria-label="Off, disabled" />
        <BaseSwitch :model-value="true" disabled aria-label="On, disabled" />
      </div>
    </section>

    <section class="catalog-section" data-catalog="dialog">
      <h2 class="catalog-heading">BaseDialog</h2>
      <div class="catalog-row">
        <button type="button" class="button" @click="dialogOpen = true">Open dialog</button>
      </div>
      <BaseDialog :open="dialogOpen" title="Sample dialog" @close="dialogOpen = false">
        <div class="catalog-dialog panel">
          <h3 class="catalog-heading">Sample dialog</h3>
          <p class="meta">Dialog text on the panel surface.</p>
          <div class="catalog-row">
            <button type="button" class="button" @click="dialogOpen = false">Cancel</button>
            <button type="button" class="button primary" @click="dialogOpen = false">Confirm</button>
          </div>
        </div>
      </BaseDialog>
    </section>

    <section class="catalog-section" data-catalog="progress">
      <h2 class="catalog-heading">ProgressBar</h2>
      <ProgressBar :value="0" label="Empty" />
      <ProgressBar :value="45" label="Partial" />
      <ProgressBar :value="100" label="Complete" />
      <ProgressBar :value="null" label="Indeterminate" />
    </section>

    <section class="catalog-section" data-catalog="toast">
      <h2 class="catalog-heading">Toast</h2>
      <div class="catalog-toasts">
        <ToastHost :duration="Infinity" />
      </div>
    </section>

    <section class="catalog-section" data-catalog="pagination">
      <h2 class="catalog-heading">Pagination</h2>
      <Pagination :page="1" :total="40" :page-size="20" />
      <Pagination :page="5" :total="200" :page-size="20" :page-size-options="[20, 50]" />
    </section>

    <section class="catalog-section" data-catalog="empty">
      <h2 class="catalog-heading">EmptyState</h2>
      <EmptyState icon="library" title="Nothing here yet" description="A sentence that says what to do next." />
    </section>

    <section class="catalog-section" data-catalog="cards">
      <h2 class="catalog-heading">BookCardView</h2>
      <BookCardView :books="SAMPLE_BOOKS" :selected-ids="SELECTED_IDS" selectable />
    </section>

    <section class="catalog-section" data-catalog="list">
      <h2 class="catalog-heading">BookListView</h2>
      <BookListView :books="SAMPLE_BOOKS" :selected-ids="SELECTED_IDS" selectable />
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import BaseDialog from '@/components/BaseDialog.vue';
import BaseSwitch from '@/components/BaseSwitch.vue';
import BookCardView from '@/components/BookCardView.vue';
import BookListView from '@/components/BookListView.vue';
import EmptyState from '@/components/EmptyState.vue';
import Pagination from '@/components/Pagination.vue';
import ProgressBar from '@/components/ProgressBar.vue';
import ToastHost from '@/components/ToastHost.vue';
import type { ColorToken } from '../utils/loadedStyles';
import { SAMPLE_BOOKS, SELECTED_SAMPLE_ID } from '../utils/sampleBooks';

defineProps<{
  theme: 'light' | 'dark';
  colors: ColorToken[];
  fontSizes: string[];
}>();

const SELECTED_IDS: ReadonlySet<string> = new Set([SELECTED_SAMPLE_ID]);

const dialogOpen = ref(false);
</script>

<style scoped>
.catalog-panel {
  background: var(--bg-gradient);
  display: grid;
  gap: 28px;
  grid-template-columns: minmax(0, 1fr);
  padding: 24px;
}

.catalog-section {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

.catalog-heading {
  font-size: 20px;
  margin: 0;
}

.catalog-swatches {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.catalog-swatch {
  align-items: center;
  display: flex;
  gap: 8px;
}

.catalog-swatch-paint {
  border: 1px solid var(--border);
  border-radius: 6px;
  flex: none;
  height: 28px;
  width: 44px;
}

.catalog-type {
  display: flex;
  gap: 24px;
  margin: 0;
}

.catalog-display {
  font-family: var(--font-display);
}

.catalog-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.catalog-toasts :deep(.reka-toast-viewport) {
  position: static;
}

.catalog-dialog {
  display: grid;
  gap: 12px;
  padding: 20px;
  width: 360px;
}
</style>
