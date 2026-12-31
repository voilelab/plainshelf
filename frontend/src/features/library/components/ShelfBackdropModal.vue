<template>
  <ConfirmModal
    :open="open"
    :title="t('library.backdrop.title')"
    :cancel-text="t('library.backdrop.done')"
    :close-label="t('library.backdrop.close')"
    confirm-hidden
    @cancel="close"
  >
    <p class="backdrop-hint">{{ t('library.backdrop.hint') }}</p>
    <h3 class="backdrop-heading">{{ t('library.backdrop.fill') }}</h3>
    <div role="radiogroup" :aria-label="t('library.backdrop.fill')">
      <div class="backdrop-swatches">
        <button
          v-for="swatch in SHELF_BACKDROP_SWATCHES"
          :key="swatch"
          type="button"
          role="radio"
          class="backdrop-swatch"
          :class="`backdrop-swatch-${swatch}`"
          :aria-checked="current?.kind === 'color' && current.swatch === swatch"
          :aria-label="t(`library.backdrop.swatch.${swatch}`)"
          :title="t(`library.backdrop.swatch.${swatch}`)"
          :disabled="busy"
          @click="run(() => setColor(swatch))"
        ></button>
      </div>
      <div class="backdrop-tiles">
        <button
          type="button"
          role="radio"
          class="backdrop-tile"
          :aria-checked="!current"
          :disabled="busy"
          @click="run(clear)"
        >
          {{ t('library.backdrop.none') }}
        </button>
        <button
          v-for="scene in SHELF_BACKDROP_SCENES"
          :key="scene"
          type="button"
          role="radio"
          class="backdrop-tile backdrop-tile-image"
          :style="{ backgroundImage: `url(&quot;${SHELF_BACKDROP_SCENE_URLS[scene]}&quot;)` }"
          :aria-checked="current?.kind === 'scene' && current.scene === scene"
          :disabled="busy"
          @click="run(() => setScene(scene))"
        >
          <span>{{ t(`library.backdrop.scene.${scene}`) }}</span>
        </button>
        <label
          class="backdrop-tile"
          :class="{ disabled: busy, 'backdrop-tile-image backdrop-tile-chosen': ownImage }"
          :style="ownImage && { backgroundImage: `url(&quot;${ownImage}&quot;)` }"
        >
          <span>{{ t(ownImage ? 'library.backdrop.replaceImage' : 'library.backdrop.chooseImage') }}</span>
          <input
            class="backdrop-file-input"
            type="file"
            accept="image/*"
            :disabled="busy"
            data-testid="backdrop-file"
            @change="onFileChange"
          />
        </label>
      </div>
    </div>
    <p class="backdrop-limit">{{ t('library.backdrop.limit', { max: maxImageMB }) }}</p>
    <fieldset class="backdrop-placement" :disabled="busy || !current">
      <legend class="backdrop-heading">{{ t('library.backdrop.placement') }}</legend>
      <label v-for="option in SHELF_BACKDROP_PLACEMENTS" :key="option" class="backdrop-placement-option">
        <input
          type="radio"
          name="shelf-backdrop-placement"
          :value="option"
          :checked="placement === option"
          @change="run(() => setPlacement(option))"
        />
        {{ t(`library.backdrop.placements.${option}`) }}
      </label>
    </fieldset>
    <label class="backdrop-strength">
      <span class="backdrop-heading">
        {{ t('library.backdrop.strength') }} <output>{{ strength }}%</output>
      </span>
      <input
        type="range"
        min="0"
        max="100"
        :value="strength"
        :disabled="placement === 'sidebar'"
        @input="previewStrength(sliderValue($event))"
        @change="run(() => setStrength(sliderValue($event)))"
      />
    </label>
    <button type="button" class="button" :disabled="busy || !current" @click="run(clear)">
      {{ t('library.backdrop.reset') }}
    </button>
    <p v-if="error" class="backdrop-error" role="alert">{{ error }}</p>
  </ConfirmModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ConfirmModal from '@/components/ConfirmModal.vue';
import { SHELF_BACKDROP_MAX_IMAGE_BYTES, SHELF_BACKDROP_SCENE_URLS, useShelfBackdrop } from '@/composables/useShelfBackdrop';
import {
  DEFAULT_SHELF_BACKDROP_DISPLAY,
  SHELF_BACKDROP_PLACEMENTS,
  SHELF_BACKDROP_SCENES,
  SHELF_BACKDROP_SWATCHES
} from '@/storage/shelfBackdrops';
import { useI18n } from '@/i18n';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useI18n();
const { current, setColor, setScene, setImage, setPlacement, setStrength, previewStrength, clear } = useShelfBackdrop();
const ownImage = computed(() => (current.value?.kind === 'image' ? current.value.url : undefined));
const placement = computed(() => (current.value ?? DEFAULT_SHELF_BACKDROP_DISPLAY).placement);
const strength = computed(() => (current.value ?? DEFAULT_SHELF_BACKDROP_DISPLAY).strength);
const busy = ref(false);
const error = ref('');
const maxImageMB = SHELF_BACKDROP_MAX_IMAGE_BYTES / 1024 / 1024;

watch(
  () => props.open,
  (open) => {
    if (open) error.value = '';
  }
);

async function run(action: () => Promise<void>): Promise<void> {
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = false;
  }
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) void run(() => setImage(file));
}

function sliderValue(event: Event): number {
  return (event.target as HTMLInputElement).valueAsNumber;
}

function close(): void {
  if (!busy.value) emit('close');
}
</script>

<style scoped>
.backdrop-hint,
.backdrop-limit {
  color: var(--text-secondary);
}

.backdrop-limit {
  font-size: 12px;
}

.backdrop-swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}

.backdrop-swatch {
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  cursor: pointer;
  height: 32px;
  padding: 0;
  width: 32px;
}

.backdrop-swatch[aria-checked='true'] {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.backdrop-swatch:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.backdrop-swatch-sage {
  background: var(--shelf-backdrop-sage);
}

.backdrop-swatch-sky {
  background: var(--shelf-backdrop-sky);
}

.backdrop-swatch-lavender {
  background: var(--shelf-backdrop-lavender);
}

.backdrop-swatch-rose {
  background: var(--shelf-backdrop-rose);
}

.backdrop-swatch-sand {
  background: var(--shelf-backdrop-sand);
}

.backdrop-swatch-slate {
  background: var(--shelf-backdrop-slate);
}

.backdrop-heading {
  display: flex;
  font-size: 14px;
  font-weight: 700;
  justify-content: space-between;
  margin: 0 0 8px;
  padding: 0;
}

.backdrop-hint + .backdrop-heading {
  margin-top: 16px;
}

.backdrop-tiles {
  margin-bottom: 8px;
}

.backdrop-tiles,
.backdrop-placement {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fit, minmax(90px, 1fr));
}

.backdrop-tile {
  align-items: center;
  background: var(--surface-subtle) center / cover no-repeat;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text);
  cursor: pointer;
  display: flex;
  font: inherit;
  font-weight: 600;
  justify-content: center;
  min-height: 72px;
  padding: 8px;
  position: relative;
  text-align: center;
}

.backdrop-tile-image span {
  background: var(--surface);
  border-radius: 6px;
  padding: 2px 8px;
}

.backdrop-tile[aria-checked='true'],
.backdrop-tile-chosen,
.backdrop-tile:focus-visible,
.backdrop-tile:focus-within {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.backdrop-tile.disabled {
  opacity: 0.6;
  pointer-events: none;
}

.backdrop-placement {
  border: 0;
  margin: 16px 0;
  min-width: 0;
  padding: 0;
}

.backdrop-placement-option {
  align-items: center;
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  gap: 6px;
  min-height: 40px;
  padding: 6px 10px;
}

.backdrop-placement-option:has(:checked) {
  border-color: var(--accent);
}

.backdrop-placement:disabled .backdrop-placement-option {
  cursor: default;
  opacity: 0.6;
}

.backdrop-placement-option input,
.backdrop-strength input {
  accent-color: var(--accent);
}

.backdrop-strength {
  display: block;
  margin-bottom: 16px;
}

.backdrop-strength input {
  width: 100%;
}

.backdrop-file-input {
  cursor: pointer;
  inset: 0;
  opacity: 0;
  position: absolute;
  width: 100%;
}

.backdrop-error {
  background: var(--danger-soft);
  border: 1px solid var(--danger-border);
  border-radius: 8px;
  color: var(--danger-ink);
  margin: 12px 0 0;
  padding: 10px;
}
</style>
