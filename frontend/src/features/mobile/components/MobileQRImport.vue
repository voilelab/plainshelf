<template>
  <div class="mobile-qr-import">
    <div v-if="error || results.length" ref="outcome" class="mobile-qr-outcome">
      <p v-if="error" role="alert">{{ error }}</p>
      <ul v-if="results.length" aria-live="polite">
        <li v-for="(result, index) in results" :key="index">{{ result.name }} — {{ t(result.message) }}</li>
      </ul>
    </div>
    <div v-if="collecting" class="mobile-qr-inputs">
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
      <slot />
    </div>
    <template v-if="preview">
      <p v-if="match?.kind === 'notShared'" role="alert">{{ t('mobileReconnect.notShared') }}</p>
      <template v-else-if="match?.kind === 'moved'">
        <dl class="mobile-qr-addresses">
          <dt>{{ t('mobileReconnect.savedAddress') }}</dt>
          <dd>{{ reconnect?.davUrl }}</dd>
          <dt>{{ t('mobileReconnect.newAddress') }}</dt>
          <dd>{{ match.shelf.url }}</dd>
        </dl>
        <p v-if="!move" aria-live="polite">{{ t('mobileReconnect.comparing') }}</p>
        <template v-else>
          <p :role="move.verdict === 'sameShare' ? undefined : 'alert'">{{ t(moveMessageKey, move.counts) }}</p>
          <template v-if="move.verdict !== 'different'">
            <p>{{ t('mobileReconnect.moveHelp') }}</p>
            <button type="button" class="button primary" :disabled="busy" @click="confirmMove">
              {{ t('mobileReconnect.confirmMove') }}
            </button>
          </template>
        </template>
      </template>
      <template v-else>
        <p>{{ t(reconnect ? 'mobileReconnect.previewHelp' : 'mobileQR.previewHelp') }}</p>
        <ul>
          <li v-for="{ shelf, existing } in plans" :key="shelf.id">
            {{ shelf.name }} — {{ shelf.url }}
            <strong>{{ t(existing.length ? 'mobileQR.willReplaceToken' : 'mobileQR.willAdd') }}</strong>
          </li>
        </ul>
        <button type="button" class="button primary" :disabled="busy || !plans.length" @click="confirm">
          {{ t(reconnect ? 'mobileReconnect.confirm' : 'settings.shelves.qrConfirm') }}
        </button>
      </template>
      <button type="button" class="button" :disabled="busy" @click="clear">{{ t('mobileShelfForm.cancel') }}</button>
    </template>
    <button v-if="openEntryID" type="button" class="button primary" :disabled="busy" @click="openShelf">
      {{ t(reconnect ? 'mobileReconnect.open' : 'mobileQR.open') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useId, useTemplateRef, watch } from 'vue';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useI18n } from '@/i18n';
import { LocalShelf, localShelfErrorKey } from '@/providers/localShelf';
import {
  getShelfEntries,
  getShelfEntryToken,
  newShelfEntry,
  replaceShelfEntryToken,
  setActiveShelfEntry,
  upsertShelfEntry,
  type DavShelfEntry
} from '@/providers/mobileConfig';
import { shelfSourceCheckMessageKey } from '@/utils/shelfSourceCheck';
import { reloadIntoApp } from '@/features/mobile/utils/reloadIntoApp';
import { moveSharedShelf } from '@/features/mobile/utils/moveSharedShelf';
import {
  judgeMove,
  matchReconnect,
  pairAddressOf,
  planLanShareImport,
  type MoveVerdict,
  type SharedShelfPlan
} from '@/features/mobile/utils/lanShareImport';
import MobileLanFinder from '@/features/mobile/components/MobileLanFinder.vue';

const props = defineProps<{ reconnect?: DavShelfEntry }>();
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
const pairAddress = ref(props.reconnect ? pairAddressOf(props.reconnect.davUrl) : '');
const pairCode = ref('');
const PAIR_ERROR_KEYS: Array<[string, string]> = [
  ['pairing code is wrong', 'mobileQR.pairWrongCode'],
  ['no pairing code is waiting', 'mobileQR.pairNotWaiting'],
  ['could not reach the share', 'mobileQR.pairUnreachable'],
  ["enter the share's IP address", 'mobileQR.pairAddressInvalid'],
  ['pairing code must be 6 digits', 'mobileQR.pairCodeInvalid'],
  ['unsupported QR version', 'mobileQR.unsupportedVersion']
];
const parseErrorKey = (message: string) =>
  message.includes('unsupported QR version') ? 'mobileQR.unsupportedVersion' : 'mobileQR.invalid';
const pairErrorKey = (message: string) =>
  PAIR_ERROR_KEYS.find(([needle]) => message.includes(needle))?.[1] ?? 'mobileQR.pairFailed';
const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : '');
const results = ref<Array<{ name: string; message: string; saved: boolean }>>([]);
const importing = ref(false);
const collecting = computed(() => {
  const finished = results.value.length > 0 && results.value.every((result) => result.saved);
  return !preview.value && !importing.value && !finished;
});
const outcome = useTemplateRef<HTMLElement>('outcome');
watch(
  () => [error.value, results.value.length],
  () => outcome.value?.scrollIntoView({ block: 'center' }),
  { flush: 'post' }
);
const openEntryID = ref('');
const allPlans = computed(() => planLanShareImport(preview.value?.shelves ?? [], getShelfEntries()));
const plans = computed(() =>
  props.reconnect ? allPlans.value.filter((plan) => plan.existing.length) : allPlans.value
);
const match = computed(() => (props.reconnect ? matchReconnect(props.reconnect, allPlans.value) : null));
const move = shallowRef<{ verdict: MoveVerdict; counts?: Record<string, number> } | null>(null);
const moveMessageKey = computed(() => {
  const verdict = move.value?.verdict;
  return verdict === 'different' && move.value?.counts?.shared === 0
    ? 'mobileReconnect.differentNoneShared'
    : `mobileReconnect.${verdict}`;
});
let alive = true;
onBeforeUnmount(() => {
  alive = false;
  emit('busy', false);
  clear();
});

function clear(): void {
  if (preview.value) preview.value.token = '';
  preview.value = null;
  move.value = null;
  pasted.value = '';
  error.value = '';
}

async function show(parsed: NonNullable<typeof preview.value>): Promise<void> {
  preview.value = parsed;
  if (!props.reconnect || match.value?.kind !== 'moved') return;
  const failure = await judgeNewAddress(props.reconnect, match.value.shelf.url, parsed.token)
    .catch(() => 'mobileReconnect.compareFailed');
  if (failure) {
    clear();
    error.value = t(failure);
  }
}

async function judgeNewAddress(entry: DavShelfEntry, url: string, token: string): Promise<string | null> {
  if ((await getShelfEntryToken(entry.id)) === token) {
    move.value = { verdict: 'sameShare' };
    return null;
  }
  const comparison = await LocalShelf.compareShareBooks({ entryId: entry.id, savedUrl: entry.davUrl, newUrl: url, token });
  const failure = shelfSourceCheckMessageKey(comparison);
  if (!failure) {
    const { shared, saved, books } = comparison;
    move.value = { verdict: judgeMove(comparison), counts: { shared, saved, books } };
  }
  return failure;
}

async function confirmMove(): Promise<void> {
  if (busy.value || !props.reconnect || !preview.value || match.value?.kind !== 'moved') return;
  const { token } = preview.value;
  const { url, name } = match.value.shelf;
  importing.value = true;
  clear();
  results.value = [];
  busy.value = true;
  try {
    const check = await LocalShelf.checkSource({ source: 'plainshelf', url, username: '', secret: token });
    const message = shelfSourceCheckMessageKey(check);
    if (!alive) return;
    if (!message) {
      await moveSharedShelf(props.reconnect, url, token);
      openEntryID.value = props.reconnect.id;
    }
    results.value = [{ name, message: message ?? 'mobileReconnect.addressUpdated', saved: !message }];
  } catch (cause) {
    results.value = [{ name, message: localShelfErrorKey(cause) ?? 'mobileReconnect.moveFailed', saved: false }];
  } finally {
    importing.value = false;
    busy.value = false;
  }
}

async function parse(text: string): Promise<void> {
  try {
    const parsed = await LocalShelf.parseLANShareQR({ text });
    if (alive) await show(parsed);
  } catch (cause) {
    error.value = t(parseErrorKey(messageOf(cause)));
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
    if (alive) await show(parsed);
  } catch (cause) {
    error.value = t(pairErrorKey(messageOf(cause)));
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

async function importShelf({ shelf, existing }: SharedShelfPlan, token: string): Promise<{ message: string; saved: boolean }> {
  const check = await LocalShelf.checkSource({ source: 'plainshelf', url: shelf.url, username: '', secret: token });
  const failure = shelfSourceCheckMessageKey(check);
  if (failure || !alive) {
    return { message: failure ?? 'settings.shelves.qrFailed', saved: false };
  }
  if (existing.length) {
    for (const entry of existing) {
      await replaceShelfEntryToken(entry.id, token);
    }
    openEntryID.value = existing[0].id;
    return { message: 'mobileQR.tokenReplaced', saved: true };
  }
  const { id } = newShelfEntry('dav');
  await upsertShelfEntry({ id, type: 'dav', name: shelf.name, davSource: 'plainshelf', davUrl: shelf.url }, token);
  openEntryID.value = id;
  return { message: 'settings.shelves.qrAdded', saved: true };
}

async function confirm(): Promise<void> {
  if (busy.value || !preview.value || (match.value && match.value.kind !== 'sameAddress')) return;
  const payload = preview.value;
  const confirmed = plans.value;
  importing.value = true;
  preview.value = null;
  results.value = [];
  busy.value = true;
  try {
    for (const plan of confirmed) {
      if (!alive) break;
      const outcome = await importShelf(plan, payload.token)
        .catch(() => ({ message: 'settings.shelves.qrFailed', saved: false }));
      results.value.push({ name: plan.shelf.name, ...outcome });
    }
  } finally {
    payload.token = '';
    importing.value = false;
    busy.value = false;
  }
}

async function openShelf(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await setActiveShelfEntry(props.reconnect?.id ?? openEntryID.value);
    reloadIntoApp();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
    busy.value = false;
  }
}
</script>

<style scoped>
.mobile-qr-import, .mobile-qr-inputs { display: grid; gap: 8px; }
textarea, input { width: 100%; box-sizing: border-box; font: inherit; }
.mobile-qr-pair { display: grid; gap: 8px; margin: 0; padding: 0; border: none; }
.mobile-qr-pair legend { padding: 0; font-weight: 600; }
.mobile-qr-import p, .mobile-qr-addresses, .mobile-qr-addresses dd { margin: 0; }
.mobile-qr-addresses { overflow-wrap: anywhere; }
.mobile-qr-addresses dt { font-weight: 600; }
.mobile-qr-addresses dd + dt { margin-top: 8px; }
ul { padding-inline-start: 20px; overflow-wrap: anywhere; }
</style>
