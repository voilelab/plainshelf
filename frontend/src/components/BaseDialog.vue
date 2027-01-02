<template>
  <DialogRoot :open="open" @update:open="onUpdateOpen">
    <DialogPortal>
      <DialogOverlay class="base-dialog-overlay" />
      <DialogContent
        class="base-dialog-content"
        :aria-describedby="describedBy"
        @open-auto-focus="onOpenAutoFocus"
        @escape-key-down="onEscapeKeyDown"
        @pointer-down-outside="onPointerDownOutside"
      >
        <VisuallyHidden>
          <DialogTitle>{{ title }}</DialogTitle>
        </VisuallyHidden>
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<script setup lang="ts">
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, VisuallyHidden } from 'reka-ui';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    dismissible?: boolean;
    busy?: boolean;
    describedBy?: string;
  }>(),
  {
    dismissible: true,
    busy: false,
    describedBy: undefined
  }
);

const emit = defineEmits<{
  close: [];
}>();

function onUpdateOpen(value: boolean): void {
  if (!value) {
    emit('close');
  }
}

function onOpenAutoFocus(event: Event): void {
  const content = event.target as HTMLElement;
  const body = content.querySelector('[data-dialog-body]');
  if (!body) return;
  event.preventDefault();
  const field = body.querySelector<HTMLElement>(
    ':is(input:not([type=radio], [type=checkbox], [type=file], [type=range]), select, textarea):not(:disabled)'
  );
  field?.focus({ preventScroll: true });
  if (!field || document.activeElement !== field) content.focus({ preventScroll: true });
}

function onEscapeKeyDown(event: Event): void {
  // Reka UI 2.10.5 DismissableLayer suppresses dismissal when the Escape event is prevented.
  event.preventDefault();
  if (!props.busy && props.dismissible) {
    emit('close');
  }
}

function onPointerDownOutside(event: Event): void {
  if (props.busy || !props.dismissible) {
    event.preventDefault();
  }
}
</script>

<style scoped>
.base-dialog-overlay {
  position: fixed;
  inset: 0;
  background: var(--overlay);
  z-index: var(--z-modal);
}

.base-dialog-content {
  position: fixed;
  top: calc(50% + (env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)) / 2);
  left: calc(50% + (env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)) / 2);
  transform: translate(-50%, -50%);
  z-index: var(--z-modal);
  max-width: calc(100vw / var(--app-zoom, 1) - var(--safe-area-inline) - 32px);
  max-height: calc(100vh / var(--app-zoom, 1) - var(--safe-area-block) - 32px);
}

.base-dialog-content:focus {
  outline: none;
}

@media (max-width: 520px) {
  .base-dialog-content {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    width: 100%;
  }
}
</style>
