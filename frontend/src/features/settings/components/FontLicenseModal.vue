<template>
  <BaseDialog :open="open" :title="title" @close="emit('close')">
    <DialogFrame size="md" :title="title" :close-label="closeLabel" @close="emit('close')">
      <p v-if="loading" role="status">{{ loadingLabel }}</p>
      <p v-else-if="error" class="font-license-modal-error" role="alert">{{ error }}</p>
      <pre v-else class="font-license-modal-text">{{ text }}</pre>

      <template #footer>
        <button class="button" type="button" @click="emit('close')">{{ closeLabel }}</button>
      </template>
    </DialogFrame>
  </BaseDialog>
</template>

<script setup lang="ts">
import BaseDialog from '@/components/BaseDialog.vue';
import DialogFrame from '@/components/DialogFrame.vue';

defineProps<{
  open: boolean;
  title: string;
  text: string;
  loading: boolean;
  error: string;
  loadingLabel: string;
  closeLabel: string;
}>();

const emit = defineEmits<{
  close: [];
}>();
</script>

<style scoped>
.font-license-modal-error {
  color: var(--danger-text);
}

.font-license-modal-text {
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-emphasis);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  margin: 0;
  overflow-wrap: anywhere;
  padding: 14px;
  white-space: pre-wrap;
}
</style>
