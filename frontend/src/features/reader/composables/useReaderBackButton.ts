import { onBeforeUnmount, onMounted } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { isMobileRuntime } from '@/providers/runtime';

const READER_BACK_CONFIRM_MS = 2_000;

interface ReaderBackButtonOptions {
  closeOpenModal: () => boolean;
  leave: () => void;
  confirmMessage: () => string;
}

export function useReaderBackButton(options: ReaderBackButtonOptions): void {
  const { showToast, dismissToast } = useToasts();
  let confirmToastID: number | null = null;
  let confirmTimer: ReturnType<typeof setTimeout> | undefined;
  let backHandle: { remove: () => Promise<void> } | null = null;
  let unmounted = false;

  function clearConfirm(): void {
    if (confirmTimer !== undefined) clearTimeout(confirmTimer);
    confirmTimer = undefined;
    if (confirmToastID !== null) dismissToast(confirmToastID);
    confirmToastID = null;
  }

  function onBack(): void {
    if (options.closeOpenModal()) {
      clearConfirm();
      return;
    }
    if (confirmTimer !== undefined) {
      clearConfirm();
      options.leave();
      return;
    }
    confirmToastID = showToast(options.confirmMessage());
    confirmTimer = setTimeout(clearConfirm, READER_BACK_CONFIRM_MS);
  }

  async function install(): Promise<void> {
    if (!isMobileRuntime()) return;
    const { App } = await import('@capacitor/app');
    const handle = await App.addListener('backButton', onBack);
    if (unmounted) {
      await handle.remove();
      return;
    }
    backHandle = handle;
  }

  onMounted(() => {
    void install();
  });

  onBeforeUnmount(() => {
    unmounted = true;
    clearConfirm();
    void backHandle?.remove();
    backHandle = null;
  });
}
