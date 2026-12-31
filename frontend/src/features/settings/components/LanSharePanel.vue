<template>
  <section class="panel settings-group" data-testid="lan-share-panel">
    <h3>{{ t('settings.lanShare.title') }}</h3>

    <label class="setting-item">
      <div>
        <div class="setting-label">{{ t('settings.lanShare.label') }}</div>
        <p class="setting-description">
          {{ t('settings.lanShare.description') }}
        </p>
      </div>
      <input
        class="setting-checkbox"
        type="checkbox"
        :checked="status?.enabled ?? false"
        :disabled="busy || !status"
        data-testid="lan-share-enabled"
        @change="onToggle($event)"
      />
    </label>

    <p v-if="error" class="settings-message settings-message-error" role="alert">
      {{ error }}
    </p>

    <template v-if="status?.enabled">
      <p v-if="status.addresses.length === 0" class="setting-description">
        {{ t('settings.lanShare.noAddress') }}
      </p>
      <div v-else-if="status.addresses.length > 1" class="setting-item">
        <div class="setting-label">
          {{ t('settings.lanShare.addressLabel') }}
        </div>
        <SelectRoot :model-value="status.host" :disabled="busy" @update:model-value="onHost">
          <SelectTrigger class="setting-select select-trigger" data-testid="lan-share-host">
            <SelectValue>{{ status.host }}</SelectValue>
          </SelectTrigger>
          <SelectPortal>
            <SelectContent class="reka-menu" position="popper" align="end" :side-offset="6" :collision-padding="SELECT_SAFE_AREA_PADDING">
              <SelectViewport>
                <SelectItem
                  v-for="address in status.addresses"
                  :key="address"
                  class="reka-menu-item"
                  :value="address"
                >
                  <SelectItemText>{{ address }}</SelectItemText>
                </SelectItem>
              </SelectViewport>
            </SelectContent>
          </SelectPortal>
        </SelectRoot>
      </div>

      <fieldset class="lan-share-shelves">
        <legend class="setting-label">
          {{ t('settings.lanShare.shelvesLabel') }}
        </legend>
        <label v-for="shelf in status.shelves" :key="shelf.id" class="lan-share-shelf">
          <input
            type="checkbox"
            :checked="shelf.shared"
            :disabled="busy"
            :data-testid="`lan-share-shelf-${shelf.id}`"
            @change="onShelf(shelf.id, $event)"
          />
          <span>{{ shelf.name }}</span>
          <span class="setting-value">{{ shelf.id }}</span>
        </label>
        <p v-if="sharedCount === 0" class="setting-description">
          {{ t('settings.lanShare.noneShared') }}
        </p>
      </fieldset>

      <div v-if="status.running" class="lan-share-connect" data-testid="lan-share-connect">
        <img
          v-if="status.qr_code"
          class="lan-share-qr"
          :src="status.qr_code"
          :alt="t('settings.lanShare.qrAlt')"
          width="180"
          height="180"
        />
        <dl class="lan-share-details">
          <dt class="setting-label">{{ t('settings.lanShare.urlLabel') }}</dt>
          <dd class="setting-value" data-testid="lan-share-url">
            {{ status.url }}
          </dd>
          <dt class="setting-label">{{ t('settings.lanShare.tokenLabel') }}</dt>
          <dd class="setting-value" data-testid="lan-share-token">
            <SpoilerText :value="status.token" :reveal-label="t('settings.lanShare.revealToken')" />
          </dd>
          <dd class="lan-share-actions">
            <button
              v-if="status.share_text"
              class="button"
              type="button"
              data-testid="lan-share-copy"
              @click="onCopy"
            >
              {{ copied ? t('settings.lanShare.copied') : t('settings.lanShare.copy') }}
            </button>
            <button class="button" type="button" :disabled="busy" @click="onRotate">
              {{ t('settings.lanShare.rotate') }}
            </button>
          </dd>
        </dl>
      </div>

      <div v-if="status.running" class="lan-share-pairing" data-testid="lan-share-pairing" aria-live="polite">
        <button class="button" type="button" :disabled="busy" data-testid="lan-share-pair" @click="onPair">
          {{ t('settings.lanShare.pair') }}
        </button>
        <template v-if="pairing.state === 'active'">
          <p class="setting-description">
            {{ t('settings.lanShare.pairActive', { time: pairRemaining }) }}
          </p>
          <p
            class="lan-share-pair-code"
            data-testid="lan-share-pair-code"
            :aria-label="t('settings.lanShare.pairCodeLabel')"
          >
            {{ pairCode }}
          </p>
        </template>
        <p v-else-if="pairing.state === 'paired'" class="setting-description" data-testid="lan-share-pair-result">
          {{ t('settings.lanShare.pairPaired', { device: pairing.device }) }}
        </p>
        <p v-else-if="pairing.state === 'voided'" class="setting-description" data-testid="lan-share-pair-result">
          {{ t('settings.lanShare.pairVoided') }}
        </p>
        <p v-else-if="pairing.state === 'expired'" class="setting-description" data-testid="lan-share-pair-result">
          {{ t('settings.lanShare.pairExpired') }}
        </p>
      </div>

      <label v-if="status.keep_awake_available" class="setting-item">
        <div>
          <div class="setting-label">{{ t('settings.lanShare.keepAwakeLabel') }}</div>
          <p class="setting-description">
            {{ t('settings.lanShare.keepAwakeDescription') }}
          </p>
        </div>
        <input
          class="setting-checkbox"
          type="checkbox"
          :checked="status.keep_awake"
          :disabled="busy"
          data-testid="lan-share-keep-awake"
          @change="onKeepAwake($event)"
        />
      </label>

      <p class="setting-description">{{ t('settings.lanShare.firewall') }}</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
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
import {
  getDesktopLANShare,
  onDesktopLANShareChanged,
  rotateDesktopLANShareToken,
  setDesktopLANShare,
  startDesktopLANSharePairing,
  type DesktopLANSharePairing,
  type DesktopLANShareStatus
} from '@/api/desktop';
import SpoilerText from '@/components/SpoilerText.vue';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { useI18n } from '@/i18n';
import { SELECT_SAFE_AREA_PADDING } from '@/utils/safeArea';

const { t } = useI18n();

const status = ref<DesktopLANShareStatus | null>(null);
const busy = ref(false);
const error = ref('');
const copied = ref(false);
watch(() => status.value?.share_text, () => {
  copied.value = false;
});

const NO_PAIRING: DesktopLANSharePairing = { state: '', code: '', expires_at: 0, device: '' };
const pairing = computed(() => status.value?.pairing ?? NO_PAIRING);
const pairCode = computed(() => pairing.value.code.replace(/^(\d{3})(\d{3})$/, '$1 $2'));
const now = ref(Date.now());
let ticker: ReturnType<typeof setInterval> | undefined;
watch(() => pairing.value.state === 'active', (active) => {
  clearInterval(ticker);
  ticker = undefined;
  now.value = Date.now();
  if (active) ticker = setInterval(() => { now.value = Date.now(); }, 1000);
}, { immediate: true });
const pairRemaining = computed(() => {
  const seconds = Math.max(0, Math.ceil((pairing.value.expires_at - now.value) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
});

const sharedCount = computed(() => status.value?.shelves.filter((s) => s.shared).length ?? 0);

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function run(action: () => Promise<DesktopLANShareStatus>): Promise<void> {
  busy.value = true;
  error.value = '';
  try {
    status.value = await action();
    error.value = status.value.error;
  } catch (err) {
    error.value = message(err);
    try {
      status.value = await getDesktopLANShare();
    } catch {
    }
  } finally {
    busy.value = false;
  }
}

function submit(change: {
  enabled?: boolean;
  host?: string;
  shelfIDs?: string[];
  keepAwake?: boolean;
}): Promise<void> {
  const current = status.value;
  if (!current) return Promise.resolve();
  return run(() =>
    setDesktopLANShare({
      enabled: change.enabled ?? current.enabled,
      host: change.host ?? current.host,
      shelfIDs: change.shelfIDs ?? current.shelves.filter((s) => s.shared).map((s) => s.id),
      keepAwake: change.keepAwake ?? current.keep_awake
    })
  );
}

function checkbox(event: Event): HTMLInputElement {
  return event.target as HTMLInputElement;
}

async function onToggle(event: Event): Promise<void> {
  const el = checkbox(event);
  await submit({ enabled: el.checked });
  el.checked = status.value?.enabled ?? false;
}

async function onKeepAwake(event: Event): Promise<void> {
  const el = checkbox(event);
  await submit({ keepAwake: el.checked });
  el.checked = status.value?.keep_awake ?? false;
}

function onHost(value: AcceptableValue): void {
  if (typeof value === 'string') void submit({ host: value });
}

async function onShelf(id: string, event: Event): Promise<void> {
  const el = checkbox(event);
  const current = status.value?.shelves.filter((s) => s.shared).map((s) => s.id) ?? [];
  await submit({
    shelfIDs: el.checked ? [...current, id] : current.filter((x) => x !== id)
  });
  el.checked = status.value?.shelves.find((s) => s.id === id)?.shared ?? false;
}

async function onCopy(): Promise<void> {
  const text = status.value?.share_text;
  if (!text || !navigator.clipboard) return;
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
  } catch (err) {
    error.value = message(err);
  }
}

function onRotate(): void {
  void run(rotateDesktopLANShareToken);
}

function onPair(): void {
  void run(startDesktopLANSharePairing);
}

let stopListening = (): void => {};

onMounted(() => {
  void run(getDesktopLANShare);
  stopListening = onDesktopLANShareChanged((next) => {
    status.value = next;
    error.value = next.error;
  });
});

onUnmounted(() => {
  stopListening();
  clearInterval(ticker);
});

const { shelves } = useShelvesStore();
watch(shelves, () => {
  void run(getDesktopLANShare);
});
</script>

<style scoped src="../styles/settings-form.css"></style>

<style scoped>
.lan-share-shelves {
  border: none;
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
}

.lan-share-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.lan-share-shelf {
  align-items: center;
  display: flex;
  gap: 8px;
}

.lan-share-connect {
  align-items: flex-start;
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.lan-share-qr {
  /* Crisp modules: the PNG is small and scaled up. */
  image-rendering: pixelated;
}

.lan-share-details {
  display: grid;
  gap: 4px;
  margin: 0;
  min-width: 0;
}

.lan-share-details dd {
  margin: 0 0 8px;
}

.lan-share-pairing {
  display: grid;
  gap: 8px;
  justify-items: start;
}

.lan-share-pair-code {
  font-size: 1.6rem;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.1em;
  margin: 0;
  user-select: all;
}
</style>
