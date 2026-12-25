import { onBeforeUnmount } from 'vue';
import { useBackHandler } from '@/composables/useBackHandler';
import { useToasts } from '@/composables/useToasts';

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

  useBackHandler(true, onBack);

  onBeforeUnmount(clearConfirm);
}
