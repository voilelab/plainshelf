<template>
  <img v-if="src" :src="src" :alt="alt" draggable="false" @error="handleError" />
  <BookJacket v-else :book-id="bookId" :title="alt" :series-index="seriesIndex" />
</template>

<script setup lang="ts">
import BookJacket from '@/components/BookJacket.vue';
import { useCoverSrc } from '@/composables/useCoverSrc';

const props = defineProps<{
  bookId: string;
  coverUrl?: string;
  alt: string;
  cacheKey?: number;
  seriesIndex?: number;
}>();

const { src, handleError } = useCoverSrc(
  () => props.bookId,
  () => props.coverUrl,
  () => props.cacheKey
);
</script>
