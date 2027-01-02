<template>
  <component :is="as" class="panel dialog-frame" :class="[`dialog-frame-${size}`, { 'is-scrolling': scrolling }]">
    <header class="dialog-frame-header">
      <slot name="title"><h2>{{ title }}</h2></slot>
      <button
        class="dialog-frame-close"
        type="button"
        :aria-label="closeLabel ?? t('common.closeDialog')"
        :disabled="closeDisabled"
        @click="emit('close')"
      >
        ×
      </button>
    </header>
    <div :id="bodyId" ref="body" class="dialog-frame-body" data-dialog-body>
      <div ref="content" class="dialog-frame-content"><slot /></div>
    </div>
    <footer v-if="$slots.footer" class="dialog-frame-footer"><slot name="footer" /></footer>
  </component>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from '@/i18n';

withDefaults(
  defineProps<{
    title: string;
    size?: 'sm' | 'md' | 'lg';
    as?: 'section' | 'form';
    closeDisabled?: boolean;
    closeLabel?: string;
    bodyId?: string;
  }>(),
  { size: 'sm', as: 'section', closeDisabled: false, closeLabel: undefined, bodyId: undefined }
);
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const body = ref<HTMLElement | null>(null);
const content = ref<HTMLElement | null>(null);
const scrolling = ref(false);
let observer: ResizeObserver | undefined;

function updateScrolling(): void {
  if (body.value) scrolling.value = body.value.scrollHeight > body.value.clientHeight + 1;
}

onMounted(() => {
  if (typeof ResizeObserver === 'undefined' || !body.value || !content.value) return;
  observer = new ResizeObserver(updateScrolling);
  observer.observe(body.value);
  observer.observe(content.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<style scoped>
.dialog-frame {
  --dialog-width: 440px;
  box-shadow: 0 16px 40px rgb(var(--shadow-rgb) / 0.2);
  display: flex;
  flex-direction: column;
  max-height: calc(100vh / var(--app-zoom, 1) - var(--safe-area-block) - 32px);
  overflow: hidden;
  padding: 0;
  width: min(var(--dialog-width), calc(100vw / var(--app-zoom, 1) - var(--safe-area-inline) - 32px));
}

.dialog-frame-md { --dialog-width: 600px; }
.dialog-frame-lg { --dialog-width: 860px; }

.dialog-frame-header {
  align-items: center;
  border-bottom: 1px solid transparent;
  display: flex;
  flex: none;
  gap: 12px;
  justify-content: space-between;
  padding: 16px 20px 12px;
}

.dialog-frame-header h2 {
  color: var(--reader-heading, inherit);
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1.35;
  margin: 0;
  overflow-wrap: anywhere;
}

.dialog-frame-close {
  align-items: center;
  background: var(--button-bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--muted);
  cursor: pointer;
  display: inline-flex;
  flex: none;
  font-size: 18px;
  height: 32px;
  justify-content: center;
  line-height: 1;
  padding: 0;
  width: 32px;
}

.dialog-frame-close:hover:not(:disabled) { background: var(--button-hover); }
.dialog-frame-close:disabled { cursor: not-allowed; opacity: 0.6; }

.dialog-frame-body {
  flex: 0 1 auto;
  font-size: 14px;
  line-height: 1.5;
  min-height: 0;
  overflow-wrap: anywhere;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px 20px 8px;
}

.dialog-frame-body:last-child { padding-bottom: 20px; }

.dialog-frame-content {
  display: grid;
  gap: 14px;
  grid-template-columns: minmax(0, 1fr);
}

.dialog-frame-content > :slotted(p) { margin: 0; }

.dialog-frame-footer {
  border-top: 1px solid transparent;
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
  padding: 12px 20px 16px;
}

.dialog-frame-footer > :slotted(.button) { min-width: 72px; }

.is-scrolling .dialog-frame-header { border-bottom-color: var(--border); }
.is-scrolling .dialog-frame-footer { border-top-color: var(--border); }

@media (max-width: 520px) {
  .dialog-frame-header { padding: 14px 16px 10px; }
  .dialog-frame-body { padding: 4px 16px 8px; }
  .dialog-frame-footer { padding: 12px 16px 16px; }
  .dialog-frame-footer > :slotted(.button) { flex: 1 1 0; min-height: 44px; }
}
</style>
