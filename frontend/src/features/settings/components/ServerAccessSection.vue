<template>
  <section class="panel settings-group" data-testid="server-access">
    <h3>{{ t('settings.serverAccess.title') }}</h3>

    <p v-if="loadError" class="settings-message settings-message-error" role="alert">
      {{ t('settings.serverAccess.loadFailed') }} {{ loadError }}
    </p>

    <dl v-if="access" class="access-list">
      <dt>{{ t('settings.serverAccess.confPath') }}</dt>
      <dd class="access-code" data-testid="server-access-conf">
        {{ access.conf_path || t('settings.serverAccess.confPathUnknown') }}
      </dd>
      <dt>{{ t('settings.serverAccess.listenAddr') }}</dt>
      <dd class="access-code">{{ access.listen_addr }}</dd>
      <dt>{{ t('settings.serverAccess.reach') }}</dt>
      <dd data-testid="server-access-reach">
        {{ access.loopback_only ? t('settings.serverAccess.reachLoopback') : t('settings.serverAccess.reachLAN') }}
      </dd>
      <dt>{{ t('settings.serverAccess.securityMode') }}</dt>
      <dd class="access-code">{{ access.security_mode }}</dd>
      <dt>{{ t('settings.serverAccess.protectRead') }}</dt>
      <dd>{{ access.protect_read ? t('settings.serverAccess.on') : t('settings.serverAccess.off') }}</dd>
      <dt>{{ t('settings.serverAccess.allowedOrigins') }}</dt>
      <dd>
        <ul class="access-origins">
          <li v-for="origin in access.allowed_origins" :key="origin" class="access-code">{{ origin }}</li>
        </ul>
      </dd>
    </dl>

    <div v-if="access?.loopback_only" class="access-open" data-testid="server-access-open">
      <h4>{{ t('settings.serverAccess.openTitle') }}</h4>
      <p class="setting-description">{{ t('settings.serverAccess.openSteps') }}</p>
      <pre class="access-snippet" data-testid="server-access-snippet">{{ openSnippet }}</pre>
      <p v-if="access.lan_addresses.length === 0" class="setting-description">
        {{ t('settings.serverAccess.openNoLAN') }}
      </p>
      <p class="setting-description">{{ t('settings.serverAccess.openRestart') }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { getServerAccess, type ServerAccess } from '@/api/serverAccess';
import { useI18n } from '@/i18n';

const { t } = useI18n();
const access = ref<ServerAccess | null>(null);
const loadError = ref('');

function listenPort(addr: string): string {
  const port = addr.slice(addr.lastIndexOf(':') + 1);
  return /^\d+$/.test(port) ? port : '20000';
}

const openSnippet = computed(() => {
  if (!access.value) return '';
  const port = listenPort(access.value.listen_addr);
  const hosts = access.value.lan_addresses.length > 0 ? access.value.lan_addresses : ['<LAN-IP>'];
  const lanOrigins = hosts.map((host) => `http://${host}:${port}`);
  const pageOrigin = /^https?:/.test(window.location.origin) ? [window.location.origin] : [];
  const origins = [...new Set([...access.value.allowed_origins, ...pageOrigin, ...lanOrigins])];
  return [
    'server_conf:',
    `  addr: 0.0.0.0:${port}`,
    'app_conf:',
    '  security:',
    '    mode: local_token',
    '    allowed_origins:',
    ...origins.map((origin) => `      - ${origin}`)
  ].join('\n');
});

onMounted(async () => {
  try {
    access.value = await getServerAccess();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
});
</script>

<style scoped src="../styles/settings-form.css"></style>

<style scoped>
.access-list {
  display: grid;
  gap: 6px 16px;
  grid-template-columns: max-content minmax(0, 1fr);
  margin: 0;
}

.access-list dt {
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}

.access-list dd {
  font-size: 13px;
  margin: 0;
  overflow-wrap: anywhere;
}

.access-code {
  font-family: monospace;
}

.access-origins {
  list-style: none;
  margin: 0;
  padding: 0;
}

.access-open h4 {
  font-size: 13px;
  margin: 8px 0 4px;
}

.access-snippet {
  background: var(--surface-sunken);
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 12px;
  margin: 8px 0;
  overflow-x: auto;
  padding: 8px 10px;
}
</style>
