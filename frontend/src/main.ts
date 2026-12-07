import { startWailsRuntime } from '@/api/wailsBindings';
import { loadPreferences } from '@/storage/preferences';
import { showStartupFailure } from './startupFailure';

async function start(): Promise<void> {
  startWailsRuntime();
  await loadPreferences();
  const { bootstrap } = await import('./bootstrap');
  await bootstrap();
}

start().catch((err: unknown) => {
  const root = document.getElementById('app');
  if (root) void showStartupFailure(root, err);
});
