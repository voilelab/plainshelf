<template>
  <BaseDialog :open="open" :title="t('libraryForms.newBook.title')" :busy="submitting" @close="onClose">
    <DialogFrame
      as="form"
      :title="t('libraryForms.newBook.title')"
      :close-label="t('libraryForms.newBook.closeLabel')"
      :close-disabled="submitting"
      @close="onClose"
      @submit.prevent="onSubmit"
    >
      <p class="meta">{{ t('libraryForms.newBook.description') }}</p>

      <div v-if="error" class="error">{{ error }}</div>

      <label class="field" for="empty-book-title">
        <span class="label">{{ t('libraryForms.newBook.titleLabel') }}</span>
        <input
          id="empty-book-title"
          ref="titleInput"
          v-model="title"
          class="input"
          type="text"
          :disabled="submitting"
          required
          maxlength="200"
          :placeholder="t('libraryForms.newBook.titlePlaceholder')"
        />
      </label>

      <template #footer>
        <button class="button" type="button" :disabled="submitting" @click="onClose">{{ t('common.cancel') }}</button>
        <button class="button primary" type="submit" :disabled="submitting || !title.trim()">
          {{ submitting ? t('libraryForms.newBook.creating') : t('libraryForms.newBook.create') }}
        </button>
      </template>
    </DialogFrame>
  </BaseDialog>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import BaseDialog from '@/components/BaseDialog.vue';
import DialogFrame from '@/components/DialogFrame.vue';
import { bookshelfWriter } from '@/providers';
import { useI18n } from '@/i18n';

const { t } = useI18n();

const props = defineProps<{
  open: boolean;
  currentFolderPath?: string;
}>();

const emit = defineEmits<{
  close: [];
  imported: [{ successCount: number }];
}>();

const title = ref('');
const error = ref('');
const submitting = ref(false);
const titleInput = ref<HTMLInputElement | null>(null);

function reset(): void {
  title.value = '';
  error.value = '';
  submitting.value = false;
}

function onClose(): void {
  if (submitting.value) {
    return;
  }
  emit('close');
}

async function onSubmit(): Promise<void> {
  const trimmedTitle = title.value.trim();
  if (!trimmedTitle || submitting.value) {
    return;
  }

  error.value = '';
  submitting.value = true;

  try {
    const emptyFile = new File([''], 'empty.txt', { type: 'text/plain' });
    await bookshelfWriter().importBook({
      title: trimmedTitle,
      folder: props.currentFolderPath,
      file: emptyFile
    });
    emit('imported', { successCount: 1 });
    emit('close');
  } catch (err) {
    error.value = err instanceof Error && err.message ? err.message : t('libraryForms.newBook.createFailed');
  } finally {
    submitting.value = false;
  }
}

watch(
  () => props.open,
  async (open) => {
    if (!open) {
      reset();
      return;
    }

    await nextTick();
    titleInput.value?.focus();
  }
);
</script>

<style scoped>
.field {
  display: grid;
  gap: 8px;
}

.label {
  color: var(--muted);
  font-size: 13px;
}
</style>
