<template>
  <div class="reader-block-window">
    <div
      v-for="(item, index) in items"
      :key="index"
      :ref="(el) => setWrapper(index, el)"
      :data-window-index="index"
      :data-window-weight="weight?.(item, index)"
      class="reader-block-window-item"
      :style="active[index] ? undefined : placeholderStyle(index)"
    >
      <slot v-if="active[index]" :item="item" :index="index" />
    </div>
  </div>
</template>

<script setup lang="ts" generic="TItem">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue';
import { measureBlockBox, type BlockBox } from '@/features/reader/utils/blockBox';

const props = withDefaults(
  defineProps<{
    items: readonly TItem[];
    estimate?: (item: TItem, index: number) => number;
    weight?: (item: TItem, index: number) => number;
    overscan?: number;
  }>(),
  { estimate: undefined, weight: undefined, overscan: 800 }
);

const active = ref<boolean[]>([]);
const boxes = ref<BlockBox[]>([]);

const wrappers = new Map<number, HTMLElement>();
let observer: IntersectionObserver | null = null;
let resizeObserver: ResizeObserver | null = null;

const supportsObserver = typeof IntersectionObserver !== 'undefined';
const supportsResizeObserver = typeof ResizeObserver !== 'undefined';

function estimateFor(index: number): number {
  const item = props.items[index];
  if (item === undefined) return 0;
  const value = props.estimate?.(item, index);
  return Number.isFinite(value) && (value as number) > 0 ? (value as number) : 320;
}

function placeholderStyle(index: number): CSSProperties {
  const { height, marginTop, marginBottom } = boxes.value[index];
  return {
    minHeight: `${height}px`,
    marginTop: marginTop ? `${marginTop}px` : undefined,
    marginBottom: marginBottom ? `${marginBottom}px` : undefined
  };
}

function measure(index: number): void {
  const el = wrappers.get(index);
  const box = el && measureBlockBox(el);
  if (box) boxes.value[index] = box;
}

function onResizes(entries: ResizeObserverEntry[]): void {
  for (const entry of entries) {
    const index = Number((entry.target as HTMLElement).dataset.windowIndex);
    if (Number.isInteger(index) && active.value[index]) measure(index);
  }
}

function reset(): void {
  const count = props.items.length;
  active.value = Array.from({ length: count }, (_unused, index) => !supportsObserver || index === 0);
  boxes.value = Array.from({ length: count }, (_unused, index) => ({
    height: estimateFor(index),
    marginTop: 0,
    marginBottom: 0
  }));
}

function onIntersections(entries: IntersectionObserverEntry[]): void {
  for (const entry of entries) {
    const index = Number((entry.target as HTMLElement).dataset.windowIndex);
    if (!Number.isInteger(index)) continue;
    if (entry.isIntersecting) {
      if (!active.value[index]) {
        active.value[index] = true;
        void nextTick(() => measure(index));
      }
    } else if (active.value[index]) {
      measure(index);
      active.value[index] = false;
    }
  }
}

function setWrapper(index: number, el: unknown): void {
  const element = el instanceof HTMLElement ? el : null;
  const previous = wrappers.get(index);
  if (previous && previous !== element) {
    observer?.unobserve(previous);
    resizeObserver?.unobserve(previous);
  }
  if (element) {
    wrappers.set(index, element);
    observer?.observe(element);
    resizeObserver?.observe(element);
  } else if (previous) {
    wrappers.delete(index);
  }
}

function connect(): void {
  if (supportsObserver) {
    observer = new IntersectionObserver(onIntersections, {
      rootMargin: `${props.overscan}px 0px`
    });
  }
  if (supportsResizeObserver) {
    resizeObserver = new ResizeObserver(onResizes);
  }
  for (const el of wrappers.values()) {
    observer?.observe(el);
    resizeObserver?.observe(el);
  }
}

function disconnect(): void {
  observer?.disconnect();
  observer = null;
  resizeObserver?.disconnect();
  resizeObserver = null;
}

reset();

watch(
  () => props.estimate,
  (next, previous) => {
    if (!next || !previous) return;
    props.items.forEach((item, index) => {
      if (active.value[index]) return;
      const ratio = next(item, index) / previous(item, index);
      const { height, marginTop, marginBottom } = boxes.value[index];
      boxes.value[index] = {
        height: height * ratio,
        marginTop: marginTop * ratio,
        marginBottom: marginBottom * ratio
      };
    });
  }
);

defineExpose({ heights: computed(() => boxes.value.map((box) => box.height)) });

onMounted(connect);
onBeforeUnmount(disconnect);

watch(
  () => props.items,
  () => {
    disconnect();
    wrappers.clear();
    reset();
    // Vue 3.5.43 refreshes callback refs during vnode patching (runtime-core setRef).
    void nextTick(connect);
  }
);
</script>

<style scoped>
.reader-block-window-item {
  /* A plain block wrapper: it must not introduce spacing of its own, so the
     reader's block margins stay owned by the rendered content inside. */
  display: block;
}
</style>
