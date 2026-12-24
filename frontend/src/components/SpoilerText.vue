<template>
  <span v-if="revealed" ref="content" class="spoiler-content" tabindex="-1">{{ value }}</span>
  <button v-else type="button" class="spoiler-cover" :aria-label="revealLabel" :title="revealLabel" @click="reveal">
    {{ '•'.repeat(value.length) }}
  </button>
</template>

<script setup lang="ts">
import { inject, nextTick, ref, useTemplateRef, watch } from 'vue';
import { spoilerScopeKey } from '@/components/spoilerScope';

const props = defineProps<{
  value: string;
  revealLabel: string;
}>();

const scope = inject(spoilerScopeKey, null);
const revealed = ref(false);
const content = useTemplateRef<HTMLElement>('content');

watch(
  [() => props.value, () => scope?.value],
  () => {
    revealed.value = false;
  }
);

async function reveal(): Promise<void> {
  revealed.value = true;
  await nextTick();
  content.value?.focus();
}
</script>

<style scoped>
.spoiler-content,
.spoiler-cover {
  font: inherit;
  overflow-wrap: anywhere;
}

.spoiler-content {
  outline: none;
  user-select: all;
}

.spoiler-cover {
  max-width: 100%;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: var(--text);
  color: transparent;
  cursor: pointer;
  text-align: start;
  user-select: none;
}
</style>
