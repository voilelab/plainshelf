<template>
  <component
    :is="shell"
    v-bind="shellProps"
    @close="emit('cancel')"
  >
    <DialogFrame
      ref="frame"
      class="confirm-modal"
      :title="title"
      :close-label="closeLabel"
      :close-disabled="busy"
      :body-id="descriptionId"
      @close="emit('cancel')"
    >
      <div class="confirm-modal-body">
        <slot>
          <p>{{ message }}</p>
        </slot>
      </div>

      <template #footer>
        <!-- Reka UI 2.10.5 AlertDialogContent focuses its registered Cancel element on open. -->
        <AlertDialogCancel v-if="destructive" as-child>
          <button class="button" type="button" :disabled="busy">
            {{ cancelText }}
          </button>
        </AlertDialogCancel>
        <button v-else class="button" type="button" :disabled="busy" @click="emit('cancel')">
          {{ cancelText }}
        </button>
        <!-- Reka UI 2.10.5 AlertDialogAction wraps DialogClose and closes on click. -->
        <button
          v-if="!confirmHidden"
          ref="confirmButton"
          class="button"
          :class="confirmVariant"
          type="button"
          :disabled="busy || confirmDisabled"
          @click="emit('confirm')"
        >
          {{ busy ? busyText : confirmText }}
        </button>
      </template>
    </DialogFrame>
  </component>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch, type ComponentPublicInstance } from 'vue';
import { AlertDialogCancel } from 'reka-ui';
import BaseAlertDialog from './BaseAlertDialog.vue';
import BaseDialog from './BaseDialog.vue';
import DialogFrame from './DialogFrame.vue';
import { useI18n } from '@/i18n';

const { t } = useI18n();

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    busyText?: string;
    busy?: boolean;
    confirmDisabled?: boolean;
    confirmHidden?: boolean;
    closeOnBackdrop?: boolean;
    closeLabel?: string;
    variant?: 'primary' | 'danger';
    initialFocus?: string;
  }>(),
  {
    message: '',
    busy: false,
    confirmDisabled: false,
    confirmHidden: false,
    closeOnBackdrop: true,
    variant: 'primary',
    initialFocus: undefined
  }
);

const confirmText = computed(() => props.confirmText ?? t('common.confirm'));
const cancelText = computed(() => props.cancelText ?? t('common.cancel'));
const busyText = computed(() => props.busyText ?? t('common.working'));
const closeLabel = computed(() => props.closeLabel ?? t('common.closeDialog'));

const emit = defineEmits<{
  cancel: [];
  confirm: [];
}>();

const descriptionId = `confirm-modal-description-${useId()}`;
const confirmButton = ref<HTMLButtonElement | null>(null);
const frame = ref<ComponentPublicInstance | null>(null);
const confirmVariant = computed(() => ({
  primary: props.variant === 'primary',
  danger: props.variant === 'danger'
}));

const destructive = computed(() => props.variant === 'danger');
const shell = computed(() => (destructive.value ? BaseAlertDialog : BaseDialog));
const shellProps = computed(() => ({
  open: props.open,
  title: props.title,
  busy: props.busy,
  describedBy: descriptionId,
  ...(destructive.value ? {} : { dismissible: props.closeOnBackdrop })
}));

watch(
  () => props.open,
  async (open) => {
    if (!open || destructive.value) {
      return;
    }

    await nextTick();

    if (props.initialFocus) {
      const target = (frame.value?.$el as HTMLElement | undefined)?.querySelector<HTMLElement>(props.initialFocus);
      if (target) {
        target.focus();
        return;
      }
    }

    if (confirmButton.value && !confirmButton.value.disabled) {
      confirmButton.value.focus();
    }
  }
);
</script>

<style scoped>
.confirm-modal-body {
  color: var(--text-secondary);
}

.confirm-modal-body :deep(p) {
  margin: 0;
}

.confirm-modal-body :deep(p + p) {
  margin-top: 8px;
}

.button.danger:hover:not(:disabled) {
  opacity: 0.85;
}
</style>
