import { computed } from 'vue';
import { useShelfCapabilities } from '@/composables/useShelfCapabilities';
import { useI18n } from '@/i18n';
import { isMobileRuntime } from '@/providers/runtime';

export function useDownloadLabel() {
  const { t } = useI18n();
  const { download: offlineDownload } = useShelfCapabilities();
  const downloadLabel = computed(() =>
    isMobileRuntime() || offlineDownload.value ? t('fileDownload.export') : t('fileDownload.download')
  );
  return { downloadLabel };
}
