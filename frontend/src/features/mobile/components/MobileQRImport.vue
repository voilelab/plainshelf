<template>
  <div class="mobile-qr-import">
    <button type="button" class="button" :disabled="busy" @click="scan">
      {{ t('mobileQR.scan') }}
    </button>
    <label :for="pasteId">{{ t('mobileQR.pasteLabel') }}</label>
    <textarea
      :id="pasteId"
      v-model="pasted"
      rows="4"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      :disabled="busy"
    />
    <button type="button" class="button" :disabled="busy || !pasted.trim()" @click="previewPasted">
      {{ t('settings.shelves.qrPreview') }}
    </button>
    <fieldset class="mobile-qr-pair">
      <legend>{{ t('mobileQR.pairTitle') }}</legend>
      <p>{{ t('mobileQR.pairHelp') }}</p>
      <MobileLanFinder @pick="pairAddress = $event" />
      <label :for="`${pasteId}-address`">{{ t('mobileQR.pairAddress') }}</label>
      <input
        :id="`${pasteId}-address`"
        v-model="pairAddress"
        type="text"
        inputmode="url"
        placeholder="192.168.1.20:20001"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        :disabled="busy"
      />
      <label :for="`${pasteId}-code`">{{ t('mobileQR.pairCode') }}</label>
      <input
        :id="`${pasteId}-code`"
        v-model="pairCode"
        type="text"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="7"
        :disabled="busy"
      />
      <button type="button" class="button" :disabled="busy || !pairAddress.trim() || !pairCode.trim()" @click="pair">
        {{ t('mobileQR.pair') }}
      </button>
    </fieldset>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="preview">
      <p>{{ t('settings.shelves.qrHelp') }}</p>
      <ul>
        <li v-for="shelf in preview.shelves" :key="shelf.id">{{ shelf.name }} — {{ shelf.url }}</li>
      </ul>
      <button type="button" class="button primary" :disabled="busy || !preview.shelves.length" @click="confirm">
        {{ t('settings.shelves.qrConfirm') }}
      </button>
      <button type="button" class="button" :disabled="busy" @click="clear">{{ t('mobileShelfForm.cancel') }}</button>
    </template>
    <ul v-if="results.length" aria-live="polite">
      <li v-for="(result, index) in results" :key="index">{{ result.name }} — {{ t(result.message) }}</li>
    </ul>
    <button v-if="added" type="button" class="button primary" :disabled="busy" @click="reloadIntoApp()">
      {{ t('mobileQR.open') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useI18n } from '@/i18n';
import { LocalShelf } from '@/providers/localShelf';
import { getShelfEntries, newShelfEntry, upsertShelfEntry } from '@/providers/mobileConfig';
import { shelfSourceCheckMessageKey } from '@/utils/shelfSourceCheck';
import { reloadIntoApp } from '@/features/mobile/utils/reloadIntoApp';
import MobileLanFinder from '@/features/mobile/components/MobileLanFinder.vue';

const Scanner = registerPlugin<{
  scan(): Promise<{ cancelled: boolean; text?: string }>;
}>('PlainShelfQRScanner');
const emit = defineEmits<{ (event: 'busy', value: boolean): void }>();
const { t } = useI18n();
const preview = shallowRef<Awaited<ReturnType<typeof LocalShelf.parseLANShareQR>> | null>(null);
const busy = ref(false);
watch(busy, (value) => emit('busy', value), { flush: 'sync' });
const error = ref('');
const pasted = ref('');
const pasteId = useId();
const pairAddress = ref('');
const pairCode = ref('');
const PAIR_ERROR_KEYS: Array<[string, string]> = [
  ['pairing code is wrong', 'mobileQR.pairWrongCode'],
  ['no pairing code is waiting', 'mobileQR.pairNotWaiting'],
  ['could not reach the share', 'mobileQR.pairUnreachable'],
  ["enter the share's IP address", 'mobileQR.pairAddressInvalid'],
  ['pairing code must be 6 digits', 'mobileQR.pairCodeInvalid']
];
const results = ref<Array<{ name: string; message: string }>>([]);
const added = ref(false);
let alive = true;
onBeforeUnmount(() => {
  alive = false;
  emit('busy', false);
  clear();
});

function clear(): void {
  if (preview.value) preview.value.token = '';
  preview.value = null;
  pasted.value = '';
  error.value = '';
}

async function parse(text: string): Promise<void> {
  try {
    const parsed = await LocalShelf.parseLANShareQR({ text });
    if (alive) preview.value = parsed;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    error.value = message || t('mobileQR.invalid');
  }
}

async function previewPasted(): Promise<void> {
  if (busy.value) return;
  const text = pasted.value.trim();
  clear();
  results.value = [];
  busy.value = true;
  try {
    await parse(text);
  } finally {
    busy.value = false;
  }
}

async function pair(): Promise<void> {
  if (busy.value) return;
  const address = pairAddress.value.trim();
  const code = pairCode.value;
  clear();
  results.value = [];
  busy.value = true;
  try {
    const parsed = await LocalShelf.pairLANShare({ address, code });
    if (alive) preview.value = parsed;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    const key = PAIR_ERROR_KEYS.find(([needle]) => message.includes(needle))?.[1];
    error.value = key ? t(key) : message || t('mobileQR.invalid');
  } finally {
    pairCode.value = '';
    busy.value = false;
  }
}

async function scan(): Promise<void> {
  if (busy.value) return;
  clear();
  results.value = [];
  busy.value = true;
  try {
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('PlainShelfQRScanner')) {
      error.value = t('mobileQR.unavailable');
      return;
    }
    const result = await Scanner.scan();
    if (!alive || result.cancelled) return;
    if (!result.text) {
      error.value = t('mobileQR.failed');
      return;
    }
    await parse(result.text);
  } catch {
    error.value = t('mobileQR.failed');
  } finally {
    busy.value = false;
  }
}

async function confirm(): Promise<void> {
  if (busy.value || !preview.value) return;
  const payload = preview.value;
  preview.value = null;
  results.value = [];
  busy.value = true;
  try {
    for (const shelf of payload.shelves) {
      if (!alive) break;
      let message = 'settings.shelves.qrFailed';
      const duplicate = getShelfEntries().some((entry) => entry.type === 'dav' &&
        entry.davSource === 'plainshelf' && entry.davUrl.replace(/\/+$/, '') === shelf.url.replace(/\/+$/, ''));
      if (duplicate) {
        message = 'settings.shelves.qrExists';
      } else {
        try {
          const check = await LocalShelf.checkSource({ source: 'plainshelf', url: shelf.url, username: '', secret: payload.token });
          if (!alive) break;
          const failure = shelfSourceCheckMessageKey(check);
          if (failure) {
            message = failure;
          } else {
            const base = newShelfEntry('dav');
            await upsertShelfEntry({ id: base.id, type: 'dav', name: shelf.name, davSource: 'plainshelf', davUrl: shelf.url }, payload.token);
            added.value = true;
            message = 'settings.shelves.qrAdded';
          }
        } catch {
        }
      }
      results.value.push({ name: shelf.name, message });
    }
  } finally {
    payload.token = '';
    busy.value = false;
  }
}
</script>

<style scoped>
.mobile-qr-import { display: grid; gap: 8px; }
textarea, input { width: 100%; box-sizing: border-box; font: inherit; }
.mobile-qr-pair { display: grid; gap: 8px; margin: 0; padding: 0; border: none; }
.mobile-qr-pair legend { padding: 0; font-weight: 600; }
.mobile-qr-pair p { margin: 0; }
ul { padding-inline-start: 20px; overflow-wrap: anywhere; }
</style>
