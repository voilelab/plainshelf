<template>
  <section class="reader-page">
    <slot name="warning" />

    <div class="reader-stage">
      <button
        ref="toggleRef"
        class="button reader-toggle"
        type="button"
        :aria-expanded="controlsVisible"
        :aria-controls="controlsId"
        @click="toggleControls"
      >
        {{ t('reader.controls') }}
      </button>

      <Transition name="reader-chrome">
        <div v-show="controlsVisible" :id="controlsId" ref="controlsRef" class="reader-chrome">
          <header class="reader-topbar">
            <button v-if="showBackNavigation" class="button reader-back" type="button" @click="emit('back')">
              {{ t('common.back') }}
            </button>
            <span v-else aria-hidden="true"></span>
            <h2 class="reader-title">{{ title }}</h2>
            <slot name="actions" />
            <slot name="notice" />
          </header>
          <slot name="bottombar" />
        </div>
      </Transition>

      <main ref="pageRef" class="reader-main" @click="onPageClick">
        <slot />
      </main>

      <Transition name="reader-chrome">
        <p v-if="showGestureHint && hint" class="reader-hint" role="status">{{ hint }}</p>
      </Transition>
    </div>

    <slot name="footer" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import {
  isReaderInteractiveTarget,
  readerTapZone,
  type ReaderTapPoint
} from '@/features/reader/utils/mobileReaderGestures';
import type { ScreenPageDirection } from '@/features/reader/utils/screenPage';
import { useGestureHint } from '@/features/reader/composables/useGestureHint';
import { useI18n } from '@/i18n';

const props = defineProps<{
  bookId: string;
  title: string;
  showBackNavigation: boolean;
  pinned: boolean;
  turnsAtSides: boolean;
  hint: string;
  hintStorageKey: string;
}>();

const emit = defineEmits<{ back: []; turn: [side: ScreenPageDirection] }>();

const { t } = useI18n();
const pageRef = ref<HTMLElement | null>(null);
const controlsRef = ref<HTMLElement | null>(null);
const toggleRef = ref<HTMLButtonElement | null>(null);
const controlsId = useId();
const controlsOpen = ref(false);
const controlsVisible = computed(() => props.pinned || controlsOpen.value);
const { showGestureHint, clearHint, showHintOnce } = useGestureHint(props.hintStorageKey);
let lastClickToggled = false;

function controlsHoldFocus(): boolean {
  return !!controlsRef.value?.contains(document.activeElement);
}

function toggleControls(): void {
  if (props.pinned) return;
  clearHint();
  controlsOpen.value = !controlsOpen.value;
}

function closeControls(): boolean {
  if (props.pinned || !controlsOpen.value) return false;
  if (controlsHoldFocus()) toggleRef.value?.focus();
  controlsOpen.value = false;
  return true;
}

watch(() => props.bookId, () => {
  controlsOpen.value = false;
});

watch(() => props.pinned, (isPinned) => {
  if (isPinned) return;
  if (controlsHoldFocus()) controlsOpen.value = true;
  if (props.hint) showHintOnce();
}, { immediate: true });

function tapPage(point: ReaderTapPoint, clickCount: number, selecting: boolean, onImage = false): void {
  const previousClickToggled = lastClickToggled;
  lastClickToggled = false;
  if (!pageRef.value) return;
  if (selecting) {
    const selectedByDoubleClick = clickCount === 2 && previousClickToggled;
    if (selectedByDoubleClick) toggleControls();
    return;
  }
  const zone = readerTapZone(point, pageRef.value.getBoundingClientRect());
  if (zone === 'center') {
    if (onImage) return;
    toggleControls();
    lastClickToggled = true;
  } else if (props.turnsAtSides && zone !== 'none') {
    clearHint();
    emit('turn', zone);
  }
}

function onPageClick(event: MouseEvent): void {
  if (event.button !== 0 || isReaderInteractiveTarget(event.target)) {
    lastClickToggled = false;
    return;
  }
  tapPage(
    event,
    event.detail,
    window.getSelection()?.isCollapsed === false,
    event.target instanceof HTMLImageElement
  );
}

defineExpose({ closeControls, toggleControls, tapPage, controlsVisible, clearHint });
</script>

<style scoped src="../styles/reader-layout.css"></style>
