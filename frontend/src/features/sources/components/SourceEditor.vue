<template>
  <section class="editor-panel" @keydown="onPanelKeydown">
    <div
      v-if="findOpen"
      :id="findBarId"
      class="editor-find-replace"
      role="group"
      :aria-label="t('sources.editor.find.groupLabel')"
    >
      <label class="control-field">
        <span class="field-label">{{ t('sources.editor.find.findLabel') }}</span>
        <input
          ref="findInputRef"
          v-model="findQuery"
          class="control-input"
          type="text"
          :placeholder="t('sources.editor.find.findPlaceholder')"
          :disabled="isEditorDisabled"
          @keydown.enter.prevent="findNext"
        />
      </label>

      <label class="control-field">
        <span class="field-label">{{ t('sources.editor.find.replaceLabel') }}</span>
        <input
          v-model="replaceQuery"
          class="control-input"
          type="text"
          :placeholder="t('sources.editor.find.replacePlaceholder')"
          :disabled="isEditorDisabled"
          @keydown="onReplaceInputKeydown"
        />
      </label>

      <label v-if="focused" class="control-field scope-field">
        <span class="field-label">{{ t('sources.editor.find.scopeLabel') }}</span>
        <SelectRoot :model-value="findScope" :disabled="isEditorDisabled" @update:model-value="onFindScopeChange">
          <SelectTrigger class="control-input select-trigger">
            <SelectValue>{{ scopeLabel }}</SelectValue>
          </SelectTrigger>
          <SelectPortal>
            <SelectContent class="reka-menu" position="popper" align="start" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
              <SelectViewport>
                <SelectItem class="reka-menu-item" value="section">
                  <SelectItemText>{{ t('sources.editor.find.scopeSection') }}</SelectItemText>
                </SelectItem>
                <SelectItem class="reka-menu-item" value="source">
                  <SelectItemText>{{ t('sources.editor.find.scopeSource') }}</SelectItemText>
                </SelectItem>
              </SelectViewport>
            </SelectContent>
          </SelectPortal>
        </SelectRoot>
      </label>

      <div class="find-actions">
        <button class="button" type="button" :disabled="disableFind" @click="findPrevious">{{ t('sources.editor.find.previous') }}</button>
        <button class="button" type="button" :disabled="disableFind" @click="findNext">{{ t('sources.editor.find.next') }}</button>
        <button class="button" type="button" :disabled="disableFind" @click="replaceNext">
          {{ t('sources.editor.find.replace') }}
        </button>
        <button class="button" type="button" :disabled="disableFind" @click="replaceAll">
          {{ t('sources.editor.find.replaceAll') }}
        </button>
      </div>

      <div class="find-options">
        <label class="find-option">
          <input v-model="caseSensitive" type="checkbox" :disabled="isEditorDisabled" />
          <span>{{ t('sources.editor.find.caseSensitive') }}</span>
        </label>
        <label class="find-option">
          <input v-model="wholeWord" type="checkbox" :disabled="isEditorDisabled" />
          <span>{{ t('sources.editor.find.wholeWord') }}</span>
        </label>
        <label class="find-option">
          <input v-model="useRegexp" type="checkbox" :disabled="isEditorDisabled" />
          <span>{{ t('sources.editor.find.regexp') }}</span>
        </label>
      </div>

      <p class="find-status" role="status" aria-live="polite">{{ findStatus }}</p>
    </div>

    <div v-if="error" class="error editor-error" role="alert">{{ error }}</div>

    <div ref="hostRef" class="source-content-editor"></div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
  type AcceptableValue
} from 'reka-ui';
import { useSourceCodeMirror } from '@/features/sources/composables/useSourceCodeMirror';
import type {
  SourceDocumentEdit,
  SourceEditorHandle,
  SourceEditorViewRange,
  SourceFindScope
} from '@/features/sources/types/editorAdapter';
import { useI18n } from '@/i18n';
import { SELECT_SAFE_AREA_PADDING } from '@/utils/safeArea';

const { t } = useI18n();

const props = defineProps<{
  modelValue: string;
  sourceId: string;
  loading?: boolean;
  saving?: boolean;
  error?: string;
  findBarId: string;
  viewRange?: SourceEditorViewRange | null;
  focused?: boolean;
  format?: 'txt' | 'md';
}>();

const emit = defineEmits<{
  documentEdit: [edit: SourceDocumentEdit];
}>();

const findOpen = defineModel<boolean>('findOpen', { default: false });
const findInputRef = ref<HTMLInputElement | null>(null);

function focusFindInput(): void {
  void nextTick(() => {
    findInputRef.value?.focus();
    findInputRef.value?.select();
  });
}

function onPanelKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && findOpen.value) {
    event.preventDefault();
    closeFind();
    return;
  }
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'f') return;
  if (!props.sourceId) return;
  event.preventDefault();
  findOpen.value = true;
  focusFindInput();
}

function closeFind(): void {
  findOpen.value = false;
  void nextTick(focusEditor);
}

watch(findOpen, (open) => {
  if (open) focusFindInput();
});

const isEditorDisabled = computed(() => !props.sourceId || props.loading || props.saving);
const findScope = ref<SourceFindScope>(props.focused ? 'section' : 'source');

// Reka UI 2.10.5 SelectItemText registers textContent on mount without refreshing the registry when locale text changes.
const scopeLabel = computed(() =>
  findScope.value === 'source'
    ? t('sources.editor.find.scopeSource')
    : t('sources.editor.find.scopeSection')
);

function onFindScopeChange(value: AcceptableValue): void {
  if (value === 'section' || value === 'source') {
    findScope.value = value;
  }
}

watch(
  () => props.focused,
  (focused, wasFocused) => {
    if (!focused) findScope.value = 'source';
    else if (!wasFocused) findScope.value = 'section';
  }
);

const {
  hostRef,
  findQuery,
  replaceQuery,
  caseSensitive,
  useRegexp,
  wholeWord,
  findStatus,
  disableFind,
  findNext,
  findPrevious,
  replaceNext,
  onReplaceInputKeydown,
  replaceAll,
  flushDocument,
  getCurrentParagraphStart,
  replaceRange,
  replaceRangeQuietly,
  jumpToOffset,
  focusAndSelect,
  focusEditor
} = useSourceCodeMirror({
  content: () => props.modelValue,
  sourceId: () => props.sourceId,
  disabled: () => isEditorDisabled.value,
  viewRange: () => props.viewRange ?? null,
  findScope: () => findScope.value,
  findOpen: () => findOpen.value,
  format: () => props.format ?? 'txt',
  contentLabel: () => t('sources.editor.contentLabel'),
  updateDocument: (edit) => emit('documentEdit', edit)
});

defineExpose<SourceEditorHandle>({
  getCurrentParagraphStart,
  replaceRange,
  replaceRangeQuietly,
  jumpToOffset,
  focusAndSelect,
  flushDocument
});
</script>

<style scoped>
.editor-panel {
  flex: 1;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/*
 * The host box only owns the layout; everything inside it is CodeMirror's own
 * DOM and is styled through EditorView.theme, which reaches past this scoped
 * stylesheet's attribute selector.
 */
.source-content-editor {
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  width: 100%;
  box-sizing: border-box;
  overflow: hidden;
  background: var(--surface);
}

.editor-find-replace {
  flex-shrink: 0;
  padding: 6px 12px;
  border-bottom: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  background: var(--surface-subtle);
}

.control-field {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 180px;
  min-width: 0;
}

.scope-field {
  flex: 0 0 auto;
}

.field-label {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
}

.control-input {
  box-sizing: border-box;
  height: 32px;
  min-width: 0;
  flex: 1;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0 10px;
  font: inherit;
}

/* The Reka SelectTrigger is a <button>; give it the white field surface and
   left alignment the native <select> had while keeping .control-input sizing. */
.select-trigger {
  align-items: center;
  background: var(--bg);
  color: inherit;
  cursor: pointer;
  display: inline-flex;
  text-align: left;
  min-width: 140px;
}

.find-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.find-actions .button {
  box-sizing: border-box;
  height: 32px;
  padding: 0 12px;
}

.find-options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}

.find-option {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--muted);
}

.find-status {
  color: var(--muted);
  font-size: 12px;
  margin: 0;
}

.editor-error {
  flex-shrink: 0;
  margin: 10px 12px;
}

@media (max-width: 900px) {
  .find-actions {
    flex-wrap: wrap;
  }
}
</style>
