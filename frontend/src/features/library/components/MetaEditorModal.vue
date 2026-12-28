<template>
  <BaseDialog
    :open="open"
    :title="t('libraryForms.editBook.title')"
    :busy="saving"
    @close="requestClose"
  >
    <section class="panel metadata-editor-modal" :aria-busy="loading || saving">
      <header class="metadata-editor-header">
        <h2>{{ t('libraryForms.editBook.title') }}</h2>
        <button
          class="metadata-editor-close"
          type="button"
          :aria-label="t('libraryForms.editBook.closeLabel')"
          :disabled="saving"
          @click="requestClose"
        >
          ×
        </button>
      </header>

      <div class="metadata-editor-body">
        <div v-if="conflict" class="metadata-editor-conflict" role="alert">
          <p>{{ t('libraryForms.editBook.conflict') }}</p>
          <div class="metadata-editor-conflict-actions">
            <button class="button metadata-editor-keep" type="button" :disabled="saving" @click="keepChanges">
              {{ t('libraryForms.editBook.conflictKeep') }}
            </button>
            <button class="button metadata-editor-reload" type="button" :disabled="saving" @click="loadCurrentBook">
              {{ t('libraryForms.editBook.conflictReload') }}
            </button>
          </div>
        </div>
        <div v-if="loading" class="metadata-editor-status" role="status">
          {{ t('libraryForms.editBook.loading') }}
        </div>
        <div v-else-if="loadError" class="metadata-editor-status metadata-editor-load-error" role="alert">
          <p>{{ loadError }}</p>
          <button class="button" type="button" @click="loadCurrentBook">
            {{ t('common.retry') }}
          </button>
        </div>
        <EditBook
          v-else-if="book"
          ref="form"
          :book="book"
          :saving="saving"
          :error="saveError"
          embedded
          @submit="saveBook"
          @cancel="requestClose"
          @dirty-change="setDirty"
        />
      </div>
    </section>
  </BaseDialog>

  <ConfirmModal
    :open="showDiscardConfirmation"
    :title="t('libraryForms.editBook.discard.title')"
    :message="t('libraryForms.editBook.discard.message')"
    :confirm-text="t('libraryForms.editBook.discard.confirm')"
    :cancel-text="t('libraryForms.editBook.discard.cancel')"
    @cancel="showDiscardConfirmation = false"
    @confirm="discardAndClose"
  />

  <ConfirmModal
    :open="overwrite !== null"
    :title="t('libraryForms.editBook.overwrite.title')"
    :confirm-text="t('libraryForms.editBook.overwrite.confirm')"
    :cancel-text="t('common.cancel')"
    @cancel="overwrite = null"
    @confirm="confirmOverwrite"
  >
    <p>{{ t('libraryForms.editBook.overwrite.message') }}</p>
    <dl class="metadata-overwrite-list">
      <div
        v-for="field in overwrite?.fields ?? []"
        :key="field"
        class="metadata-overwrite-field"
        :data-field="field"
      >
        <dt>{{ t(`libraryForms.editBook.overwrite.fields.${field}`) }}</dt>
        <dd class="metadata-overwrite-theirs">
          {{ t('libraryForms.editBook.overwrite.theirs', { value: describeField(field, overwrite!.theirs) }) }}
        </dd>
        <dd class="metadata-overwrite-mine">
          {{ t('libraryForms.editBook.overwrite.mine', { value: describeField(field, overwrite!.mine) }) }}
        </dd>
      </div>
    </dl>
  </ConfirmModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import BaseDialog from '@/components/BaseDialog.vue';
import ConfirmModal from '@/components/ConfirmModal.vue';
import EditBook from '@/features/library/components/EditBook.vue';
import { ApiError } from '@/api/client';
import { bookshelfWriter, getBookshelfProvider } from '@/providers';
import {
  bookFormFields,
  changedBookFields,
  type BookFormField,
  type BookFormFields
} from '@/features/library/utils/bookFormFields';
import type { Book, BookUpdateRequest } from '@/types/book';
import { formatLanguage } from '@/utils/language';
import { useI18n } from '@/i18n';

const props = defineProps<{
  open: boolean;
  bookId: string | null;
}>();

const emit = defineEmits<{
  close: [];
  submit: [payload: BookUpdateRequest];
  saved: [book: Book];
  'dirty-change': [dirty: boolean];
}>();

const BOOK_META_CONFLICT = 'BOOK_META_CONFLICT';

interface PendingOverwrite {
  fields: BookFormField[];
  mine: BookFormFields;
  theirs: BookFormFields;
  payload: BookUpdateRequest;
  revision?: string;
}

const { t } = useI18n();
const book = ref<Book | null>(null);
const loading = ref(false);
const saving = ref(false);
const loadError = ref('');
const saveError = ref('');
const conflict = ref(false);
const dirty = ref(false);
const showDiscardConfirmation = ref(false);
const form = ref<InstanceType<typeof EditBook> | null>(null);
const overwrite = ref<PendingOverwrite | null>(null);
let session = 0;

function setDirty(value: boolean): void {
  dirty.value = value;
  emit('dirty-change', value);
}

watch(
  () => [props.open, props.bookId] as const,
  ([open]) => {
    session += 1;
    showDiscardConfirmation.value = false;
    setDirty(false);
    saving.value = false;
    saveError.value = '';
    conflict.value = false;
    overwrite.value = null;

    if (!open) {
      loading.value = false;
      loadError.value = '';
      book.value = null;
      return;
    }

    void loadCurrentBook();
  },
  { immediate: true }
);

async function loadCurrentBook(): Promise<void> {
  const bookId = props.bookId;
  const request = (session += 1);
  book.value = null;
  setDirty(false);
  loading.value = true;
  loadError.value = '';
  saveError.value = '';
  conflict.value = false;
  overwrite.value = null;

  if (!bookId) {
    loading.value = false;
    loadError.value = t('libraryForms.editBook.loadFailed');
    return;
  }

  try {
    const latestBook = await getBookshelfProvider().getBook(bookId);
    if (request !== session || !props.open || props.bookId !== bookId) {
      return;
    }
    book.value = latestBook;
  } catch (error) {
    if (request !== session || !props.open || props.bookId !== bookId) {
      return;
    }
    loadError.value = error instanceof Error
      ? error.message
      : t('libraryForms.editBook.loadFailed');
  } finally {
    if (request === session) {
      loading.value = false;
    }
  }
}

function requestClose(): void {
  if (saving.value) {
    return;
  }
  if (dirty.value) {
    showDiscardConfirmation.value = true;
    return;
  }
  emit('close');
}

function discardAndClose(): void {
  showDiscardConfirmation.value = false;
  setDirty(false);
  emit('close');
}

async function saveBook(payload: BookUpdateRequest): Promise<void> {
  if (saving.value) {
    return;
  }
  conflict.value = false;
  await runSave((currentBook, isCurrent) => sendUpdate(currentBook, isCurrent, payload, currentBook.revision));
}

async function keepChanges(): Promise<void> {
  const changes = form.value?.readChanges();
  if (!changes) {
    return;
  }
  if (Object.keys(changes).length === 0) {
    await loadCurrentBook();
    return;
  }

  await runSave(async (currentBook, isCurrent) => {
    const latestBook = await getBookshelfProvider().getBook(currentBook.id);
    if (!isCurrent()) {
      return;
    }

    const opened = bookFormFields(currentBook);
    const theirs = bookFormFields(latestBook);
    const mine = { ...opened, ...changes };
    const changedElsewhere = changedBookFields(opened, theirs);
    const fields = changedBookFields(theirs, mine).filter(
      (field) => field in changes && changedElsewhere.includes(field)
    );
    if (fields.length > 0) {
      overwrite.value = { fields, mine, theirs, payload: changes, revision: latestBook.revision };
      return;
    }
    await sendUpdate(currentBook, isCurrent, changes, latestBook.revision);
  });
}

async function confirmOverwrite(): Promise<void> {
  const confirmed = overwrite.value;
  overwrite.value = null;
  if (confirmed) {
    await runSave((currentBook, isCurrent) => sendUpdate(currentBook, isCurrent, confirmed.payload, confirmed.revision));
  }
}

async function runSave(
  save: (currentBook: Book, isCurrent: () => boolean) => Promise<void>
): Promise<void> {
  const currentBook = book.value;
  if (!currentBook || saving.value) {
    return;
  }

  const request = session;
  const isCurrent = () => request === session && props.open && props.bookId === currentBook.id;
  saving.value = true;
  saveError.value = '';
  try {
    await save(currentBook, isCurrent);
  } catch (error) {
    if (!isCurrent()) {
      return;
    }
    if (error instanceof ApiError && error.code === BOOK_META_CONFLICT) {
      conflict.value = true;
      return;
    }
    saveError.value = error instanceof Error
      ? error.message
      : t('libraryForms.editBook.saveFailed');
  } finally {
    if (request === session) {
      saving.value = false;
    }
  }
}

async function sendUpdate(
  currentBook: Book,
  isCurrent: () => boolean,
  payload: BookUpdateRequest,
  revision?: string
): Promise<void> {
  emit('submit', payload);
  const updatedBook = await bookshelfWriter().updateBook(
    currentBook.id,
    revision ? { ...payload, revision } : payload
  );
  if (!isCurrent()) {
    return;
  }
  book.value = updatedBook;
  setDirty(false);
  emit('saved', updatedBook);
  emit('close');
}

function describeField(field: BookFormField, values: BookFormFields): string {
  return fieldText(field, values) || t('libraryForms.editBook.overwrite.empty');
}

function fieldText(field: BookFormField, values: BookFormFields): string {
  switch (field) {
    case 'authors':
    case 'tags':
      return values[field].join(', ');
    case 'language':
      return values.language && formatLanguage(values.language);
    case 'star':
      if (values.star === 0) return '';
      return values.star === 1
        ? t('libraryForms.editBook.starValueOne')
        : t('libraryForms.editBook.starValueMany', { count: values.star });
    case 'nsfw':
      return t(`libraryForms.editBook.overwrite.${values.nsfw ? 'marked' : 'notMarked'}`);
    case 'identifiers':
      return Object.entries(values.identifiers).map(([key, value]) => `${key}: ${value}`).join(', ');
    case 'series':
      return values.series ? `${values.series.name} #${values.series.index}` : '';
    default:
      return values[field];
  }
}
</script>

<style scoped>
.metadata-editor-modal {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  width: min(860px, calc(100vw / var(--app-zoom, 1) - var(--safe-area-inline) - 32px));
  max-height: calc(100vh / var(--app-zoom, 1) - var(--safe-area-block) - 32px);
  overflow: hidden;
}

.metadata-editor-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--border);
}

.metadata-editor-header h2,
.metadata-editor-load-error p {
  margin: 0;
}

.metadata-editor-header h2 {
  font-size: 20px;
  line-height: 1.25;
}

.metadata-editor-header p {
  margin-top: 4px;
  color: var(--muted);
  font-size: 13px;
}

.metadata-editor-close {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-size: 21px;
  line-height: 1;
}

.metadata-editor-close:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.metadata-editor-body {
  min-height: 0;
  padding: 16px 20px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.metadata-editor-status {
  display: grid;
  min-height: 160px;
  place-content: center;
  color: var(--muted);
  text-align: center;
}

.metadata-editor-load-error {
  gap: 12px;
}

.metadata-editor-conflict {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.metadata-editor-conflict p {
  margin: 0;
}

.metadata-editor-conflict-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.metadata-overwrite-list {
  display: grid;
  gap: 10px;
  max-height: calc(50vh / var(--app-zoom, 1));
  margin: 12px 0 0;
  overflow-y: auto;
}

.metadata-overwrite-field dt {
  color: var(--text);
  font-weight: 600;
}

.metadata-overwrite-field dd {
  margin: 0;
  white-space: pre-wrap;
}

.metadata-editor-load-error .button {
  justify-self: center;
}

@media (max-width: 520px) {
  .metadata-editor-modal {
    width: calc(100vw / var(--app-zoom, 1) - var(--safe-area-inline) - 16px);
    max-height: calc(100vh / var(--app-zoom, 1) - var(--safe-area-block) - 16px);
  }

  .metadata-editor-header {
    padding: 14px;
  }

  .metadata-editor-body {
    padding: 12px 14px;
  }
}
</style>
