import { computed, ref } from 'vue';
import { useEpubOpenPreference, usePdfOpenPreference } from '@/composables/useFileOpenPreferences';
import { useToasts } from '@/composables/useToasts';
import { t } from '@/i18n';
import { getPlatformCapabilities, type ExternalOpenResult } from '@/providers/platformCapabilities';
import { ServerUnreachableError } from '@/providers/serverUnreachableError';

const openingSources = ref<ReadonlySet<string>>(new Set());

function failureMessage(result: ExternalOpenResult): string {
  return result.code === 'NO_APP' ? t('externalOpen.noApp') : t('externalOpen.launchFailed');
}

function errorText(err: unknown): string {
  if (err instanceof ServerUnreachableError) return t('bookDetail.errors.exportNeedsServer');
  return err instanceof Error ? err.message : String(err);
}

export function useExternalOpen() {
  const { showToast, dismissToast } = useToasts();
  const { pdfOpenMode } = usePdfOpenPreference();
  const { epubOpenMode } = useEpubOpenPreference();

  const canOpenExternally = computed(() => Boolean(getPlatformCapabilities().openSourceExternally));
  const alwaysOpensCopy = computed(() => getPlatformCapabilities().externalOpenUsesCopy === true);
  const opensPdfExternally = computed(() => canOpenExternally.value && pdfOpenMode.value === 'default-app');
  const opensEpubExternally = computed(
    () => canOpenExternally.value && (epubOpenMode.value === 'default-app' || !getPlatformCapabilities().viewsEpubOriginals)
  );

  function reportFailure(message: string, bookId: string, sourceId: string): void {
    const save = getPlatformCapabilities().saveSourceToFile;
    showToast(message, {
      variant: 'danger',
      action: save && {
        label: t('externalOpen.download'),
        run: () => {
          save(bookId, sourceId).then(
            (location) => {
              if (location) showToast(t('bookDetail.messages.exported', { location }));
            },
            (err: unknown) => {
              showToast(errorText(err), { variant: 'danger' });
            }
          );
        }
      }
    });
  }

  async function openExternally(bookId: string, sourceId: string): Promise<void> {
    const open = getPlatformCapabilities().openSourceExternally;
    const key = `${bookId}/${sourceId}`;
    if (!open || openingSources.value.has(key)) return;

    openingSources.value = new Set([...openingSources.value, key]);
    const progressToast = showToast(t('externalOpen.opening'));
    try {
      const result = await open(bookId, sourceId);
      if (result.code === 'NEEDS_CONNECTION') {
        dismissToast(progressToast);
        showToast(t('externalOpen.needsConnection'), { variant: 'danger' });
      } else if (result.code) {
        dismissToast(progressToast);
        reportFailure(failureMessage(result), bookId, sourceId);
      } else if (result.read_only_copy) {
        dismissToast(progressToast);
        showToast(t('externalOpen.openedCopy'));
      }
    } catch (err) {
      dismissToast(progressToast);
      reportFailure(t('externalOpen.openFailed', { reason: errorText(err) }), bookId, sourceId);
    } finally {
      openingSources.value = new Set([...openingSources.value].filter((other) => other !== key));
    }
  }

  function isOpeningExternally(bookId: string, sourceId: string): boolean {
    return openingSources.value.has(`${bookId}/${sourceId}`);
  }

  return { alwaysOpensCopy, opensPdfExternally, opensEpubExternally, openExternally, isOpeningExternally };
}
