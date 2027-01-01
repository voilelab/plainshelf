<template>
  <BaseDialog :open="open" :title="heading" :busy="busy || creatingFolder" @close="emit('cancel')">
    <section class="panel move-books-modal">
      <h2>{{ heading }}</h2>
      <label>
        <span>{{ t('bookCollection.selection.moveTarget') }}</span>
        <select v-model="target" class="input" :disabled="creatingFolder">
          <option value="" disabled>{{ t('bookCollection.selection.chooseFolder') }}</option>
          <option value="/">{{ t('bookCollection.selection.rootFolder') }}</option>
          <option v-for="option in targetOptions" :key="option" :value="option">{{ option }}</option>
        </select>
      </label>
      <form v-if="newFolderOpen" class="move-books-new-folder" @submit.prevent="submitNewFolder">
        <label :for="newFolderInputId">
          {{ t('bookCollection.selection.newFolderName', { parent: newFolderParentLabel }) }}
        </label>
        <div class="move-books-new-folder-row">
          <input
            :id="newFolderInputId"
            ref="newFolderInput"
            v-model="newFolderName"
            class="input"
            type="text"
            autocomplete="off"
            :disabled="creatingFolder"
          >
          <button type="submit" class="button" :disabled="creatingFolder || !newFolderName.trim()">
            {{ creatingFolder ? t('layout.createFolder.creating') : t('layout.createFolder.create') }}
          </button>
          <button
            type="button"
            class="button move-books-new-folder-close"
            :aria-label="t('bookCollection.selection.newFolderCancel')"
            :title="t('bookCollection.selection.newFolderCancel')"
            :disabled="creatingFolder"
            @click="closeNewFolder"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </form>
      <button
        v-else
        type="button"
        class="button move-books-new-folder-toggle"
        :disabled="busy"
        @click="openNewFolder"
      >
        {{ t('bookCollection.selection.newFolder') }}
      </button>
      <p v-if="shownError" class="move-books-error" role="alert">{{ shownError }}</p>
      <footer>
        <button type="button" class="button" :disabled="busy || creatingFolder" @click="emit('cancel')">
          {{ t('common.cancel') }}
        </button>
        <button type="button" class="button primary" :disabled="busy || creatingFolder || !target" @click="submit">
          {{ busy ? busyText : confirmText }}
        </button>
      </footer>
    </section>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import BaseDialog from '@/components/BaseDialog.vue';
import { bookshelfWriter } from '@/providers';
import { createdFolderDestination } from '@/utils/folders';
import { useFolderStore } from '@/composables/useFolderStore';
import { useI18n } from '@/i18n';

const props = defineProps<{
  open: boolean;
  count: number;
  options: string[];
  busy?: boolean;
  title?: string;
  error?: string;
  busyLabel?: string;
  confirmLabel?: string;
}>();
const emit = defineEmits<{ cancel: []; submit: [targetFolder: string] }>();
const { t } = useI18n();
const { fetchFolders } = useFolderStore();
const target = ref('');
const newFolderOpen = ref(false);
const newFolderName = ref('');
const newFolderInput = ref<HTMLInputElement | null>(null);
const newFolderInputId = `move-books-new-folder-${useId()}`;
const creatingFolder = ref(false);
const createdFolder = ref('');
const newFolderError = ref('');

const heading = computed(() => props.title ?? t('bookCollection.selection.moveTitle'));
const busyText = computed(() => props.busyLabel ?? t('bookCollection.selection.moving'));
const confirmText = computed(() => (
  props.confirmLabel
    ?? (props.count === 1
      ? t('bookCollection.selection.confirmMoveOne')
      : t('bookCollection.selection.confirmMove', { count: props.count }))
));
const targetOptions = computed(() => (
  createdFolder.value && !props.options.includes(createdFolder.value)
    ? [...props.options, createdFolder.value]
    : props.options
));
const newFolderParent = computed(() => (target.value === '/' ? '' : target.value));
const newFolderParentLabel = computed(() => newFolderParent.value || t('bookCollection.selection.rootFolder'));
const shownError = computed(() => newFolderError.value || props.error);

watch(() => props.open, (open) => {
  if (!open) return;
  target.value = '';
  createdFolder.value = '';
  closeNewFolder();
});

function submit(): void { if (target.value) emit('submit', target.value === '/' ? '' : target.value); }

async function openNewFolder(): Promise<void> {
  newFolderOpen.value = true;
  newFolderName.value = '';
  newFolderError.value = '';
  await nextTick();
  newFolderInput.value?.focus();
}

function closeNewFolder(): void {
  newFolderOpen.value = false;
  newFolderName.value = '';
  newFolderError.value = '';
}

async function submitNewFolder(): Promise<void> {
  const name = newFolderName.value.trim();
  if (!name || creatingFolder.value) return;
  if (name.includes('/')) {
    newFolderError.value = t('layout.createFolder.invalidName');
    return;
  }
  const path = createdFolderDestination(newFolderParent.value, name);
  creatingFolder.value = true;
  newFolderError.value = '';
  try {
    await bookshelfWriter().createFolder(path);
    await fetchFolders();
    createdFolder.value = path;
    target.value = path;
    closeNewFolder();
  } catch (err) {
    newFolderError.value = err instanceof Error && err.message ? err.message : t('layout.folderErrors.createFailed');
  } finally {
    creatingFolder.value = false;
  }
}
</script>

<style scoped>
.move-books-modal { display: grid; gap: 16px; max-width: 440px; padding: 18px; width: min(100%, 440px); }
.move-books-modal h2 { margin: 0; }
.move-books-modal label { display: grid; gap: 6px; }
.move-books-modal footer { display: flex; gap: 8px; justify-content: flex-end; }
.move-books-new-folder { display: grid; gap: 6px; }
.move-books-new-folder-row { align-items: stretch; display: flex; gap: 8px; }
.move-books-new-folder-row .input { flex: 1; min-width: 0; }
.move-books-new-folder-close { font-size: 18px; line-height: 1; padding-inline: 12px; }
.move-books-new-folder-toggle { justify-self: start; }
.move-books-error { color: var(--danger-ink); font-size: 13px; margin: 0; }
</style>
