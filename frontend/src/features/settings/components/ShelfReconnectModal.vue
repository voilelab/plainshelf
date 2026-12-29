<template>
  <ConfirmModal
    :open="open"
    :title="t('mobileReconnect.title', { name: shelf.name })"
    :confirm-text="t(move ? 'mobileReconnect.confirmMove' : 'layout.shelf.reconnect')"
    :cancel-text="t('common.cancel')"
    :busy-text="t('shelfSource.checking')"
    :busy="busy"
    :confirm-disabled="!ready"
    :close-label="t('desktopReconnect.close')"
    initial-focus="[data-testid='reconnect-share-text'], [data-testid='reconnect-url']"
    @cancel="emit('close')"
    @confirm="submit"
  >
    <form class="shelf-reconnect" @submit.prevent="submit">
      <p>{{ t('desktopReconnect.help') }}</p>

      <div v-if="mode === 'share'" class="shelf-reconnect-field">
        <label :for="`${id}-share`">{{ t('desktopReconnect.shareText') }}</label>
        <textarea
          :id="`${id}-share`"
          v-model="shareText"
          class="input"
          rows="4"
          spellcheck="false"
          autocomplete="off"
          :disabled="busy"
          data-testid="reconnect-share-text"
        />
      </div>
      <template v-else>
        <div class="shelf-reconnect-field">
          <label :for="`${id}-url`">{{ t('shelfSource.urlLabel') }}</label>
          <input
            :id="`${id}-url`"
            v-model="url"
            class="input"
            type="url"
            spellcheck="false"
            :disabled="busy"
            data-testid="reconnect-url"
          />
        </div>
        <div v-if="shelf.source === 'webdav'" class="shelf-reconnect-field">
          <label :for="`${id}-username`">{{ t('shelfSource.usernameLabel') }}</label>
          <input
            :id="`${id}-username`"
            v-model="username"
            class="input"
            type="text"
            spellcheck="false"
            autocomplete="off"
            :disabled="busy"
          />
        </div>
        <div class="shelf-reconnect-field">
          <label :for="`${id}-secret`">
            {{ t(shelf.source === 'webdav' ? 'shelfSource.passwordLabel' : 'shelfSource.tokenLabel') }}
          </label>
          <input
            :id="`${id}-secret`"
            v-model="secret"
            class="input"
            type="password"
            autocomplete="off"
            :disabled="busy"
            data-testid="reconnect-secret"
          />
        </div>
      </template>
      <button
        v-if="shelf.source === 'plainshelf'"
        type="button"
        class="button shelf-reconnect-mode"
        :disabled="busy"
        data-testid="reconnect-mode"
        @click="mode = mode === 'share' ? 'manual' : 'share'"
      >
        {{ t(mode === 'share' ? 'desktopReconnect.useManual' : 'desktopReconnect.useShareText') }}
      </button>

      <p v-if="error" class="settings-message settings-message-error" role="alert">{{ error }}</p>
      <div v-if="move" class="shelf-reconnect-move" role="alert" data-testid="reconnect-move">
        <dl>
          <dt>{{ t('mobileReconnect.savedAddress') }}</dt>
          <dd>{{ shelf.url }}</dd>
          <dt>{{ t('mobileReconnect.newAddress') }}</dt>
          <dd>{{ move.url }}</dd>
        </dl>
        <p>{{ t(`mobileReconnect.${move.reason}`, { saved: move.saved, shared: move.shared }) }}</p>
      </div>
    </form>
  </ConfirmModal>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, useId, watch } from 'vue';
import type { DesktopReconnectShelfResult } from '@/api/desktop';
import ConfirmModal from '@/components/ConfirmModal.vue';
import { useToasts } from '@/composables/useToasts';
import type { ReconnectableShelf } from '@/features/settings/utils/reconnectableShelf';
import { useI18n } from '@/i18n';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import { shelfSourceCheckMessageKey, shelfSourceNeedsSecret } from '@/utils/shelfSourceCheck';

const props = defineProps<{ shelf: ReconnectableShelf }>();
const emit = defineEmits<{ close: []; reconnected: [id: string] }>();
const { t } = useI18n();
const { showToast } = useToasts();
const id = useId();
const open = ref(false);
onMounted(() => {
  open.value = true;
});

const REASON_KEYS: Record<string, string> = {
  SHARE_INVALID: 'mobileQR.invalid',
  SHARE_UNSUPPORTED: 'mobileQR.unsupportedVersion',
  NOT_SHARED: 'mobileReconnect.notShared',
  ADDRESS_LISTED: 'desktopReconnect.listed',
  ADDRESS_INVALID: 'shelfSource.checkFailed',
  different: 'mobileReconnect.different'
};

const mode = ref<'share' | 'manual'>(props.shelf.source === 'plainshelf' ? 'share' : 'manual');
const shareText = ref('');
const url = ref(props.shelf.url);
const username = ref(props.shelf.username ?? '');
const secret = ref('');
const busy = ref(false);
const error = ref('');
const move = shallowRef<DesktopReconnectShelfResult | null>(null);

const ready = computed(() =>
  mode.value === 'share'
    ? shareText.value.trim() !== ''
    : url.value.trim() !== '' &&
      (secret.value.trim() !== '' || !shelfSourceNeedsSecret(props.shelf.source, username.value))
);

watch([mode, shareText, url, username, secret], () => {
  error.value = '';
  move.value = null;
});

function refusal({ reason, saved, shared }: DesktopReconnectShelfResult): string {
  if (reason === 'different' && shared === 0) {
    return t('mobileReconnect.differentNoneShared', { saved });
  }
  const key = REASON_KEYS[reason] ?? shelfSourceCheckMessageKey({ code: reason, books: 0 });
  return t(key ?? 'desktopReconnect.failed', { saved, shared });
}

async function submit(): Promise<void> {
  if (busy.value || !ready.value) return;
  const manual = mode.value === 'manual';
  const confirmed = move.value !== null;
  busy.value = true;
  error.value = '';
  try {
    const result = await getPlatformCapabilities().shelves!.reconnectShelf!({
      shelfID: props.shelf.id,
      shareText: manual ? '' : shareText.value,
      url: manual ? url.value : '',
      username: manual ? username.value : '',
      secret: manual ? secret.value : '',
      confirmed
    });
    move.value = result.status === 'confirm' ? result : null;
    if (result.status === 'refused') {
      error.value = refusal(result);
    }
    if (result.status === 'updated') {
      showToast(t('desktopReconnect.done', { name: props.shelf.name }));
      emit('reconnected', props.shelf.id);
    }
  } catch {
    move.value = null;
    error.value = t('desktopReconnect.failed');
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped src="../styles/settings-form.css"></style>

<style scoped>
.shelf-reconnect,
.shelf-reconnect-field {
  display: grid;
  gap: 6px;
}

.shelf-reconnect {
  gap: 14px;
}

.shelf-reconnect p,
.shelf-reconnect dl,
.shelf-reconnect dd {
  margin: 0;
}

.shelf-reconnect-field label,
.shelf-reconnect dt {
  font-size: 0.85rem;
  font-weight: 600;
}

.shelf-reconnect-mode {
  justify-self: start;
}

.shelf-reconnect-move {
  display: grid;
  gap: 10px;
  overflow-wrap: anywhere;
}

.shelf-reconnect dd + dt {
  margin-top: 6px;
}
</style>
