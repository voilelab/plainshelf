import { computed, ref, shallowRef } from 'vue';
import { useReadingJumps, type JumpRun } from '@/features/reader/composables/useReadingJumps';
import {
  cfiAtOffset,
  locationSections,
  offsetOfPlace,
  type EpubLocations
} from '@/features/reader/utils/epubLocations';
import type { EpubPosition, EpubViewer } from '@/features/reader/utils/epubViewer';
import { epubFingerprint, getEpubLocations, saveEpubLocations } from '@/storage/epubLocations';

interface PendingJump {
  from: string;
  kind: JumpRun | null;
  offset: number | null;
  landed: boolean;
}

export function useEpubProgress() {
  const jumps = useReadingJumps<string>();
  const viewer = shallowRef<EpubViewer | null>(null);
  const locations = shallowRef<EpubLocations | null>(null);
  const failed = ref(false);
  const position = shallowRef<EpubPosition | null>(null);
  const chosenOffset = ref<number | null>(null);
  let pending: PendingJump | null = null;
  let locating: AbortController | null = null;

  const total = computed(() => locations.value?.starts.length ?? 0);
  const located = computed(() => locations.value !== null && position.value !== null);
  const offset = computed(() => {
    if (!locations.value || !position.value) return 0;
    if (chosenOffset.value !== null) return chosenOffset.value;
    return position.value.atEnd ? total.value : offsetOfPlace(locations.value, position.value.place);
  });
  const percent = computed(() => (located.value ? Math.round((offset.value / total.value) * 100) : null));
  const sections = computed(() =>
    locations.value && viewer.value
      ? locationSections(viewer.value.toc.map(({ title }) => title), locations.value)
      : []
  );

  function reset(): void {
    locating?.abort();
    locating = null;
    viewer.value = null;
    locations.value = null;
    failed.value = false;
    position.value = null;
    chosenOffset.value = null;
    pending = null;
    jumps.clear();
  }

  async function locate(opened: EpubViewer, data: ArrayBuffer, bookId: string, sourceId: string): Promise<void> {
    viewer.value = opened;
    const controller = new AbortController();
    locating = controller;
    const { signal } = controller;
    try {
      const fingerprint = epubFingerprint(data);
      const stored = await getEpubLocations(bookId, sourceId, fingerprint).catch(() => null);
      if (signal.aborted) return;
      const found = stored ?? (await opened.locate(signal));
      if (signal.aborted) return;
      locations.value = found;
      if (!stored) await saveEpubLocations(bookId, sourceId, fingerprint, found).catch(() => {});
    } catch {
      if (!signal.aborted) failed.value = true;
    }
  }

  function relocated(next: EpubPosition): void {
    if (pending?.landed) {
      jumps.record(pending.from, next.cfi, pending.kind);
      chosenOffset.value = pending.offset;
      pending = null;
    } else if (next.cfi !== position.value?.cfi) {
      chosenOffset.value = null;
    }
    position.value = next;
  }

  async function jumpTo(target: string, kind: JumpRun | null = null, offset: number | null = null): Promise<void> {
    const jump = position.value && { from: position.value.cfi, kind, offset, landed: false };
    pending = jump;
    await viewer.value?.goTo(target);
    if (jump) jump.landed = true;
  }

  function followLink(): void {
    if (position.value) pending = { from: position.value.cfi, kind: null, offset: null, landed: true };
  }

  function cancelJump(): void {
    pending = null;
  }

  function jumpToOffset(offset: number, byKeyboard: boolean): void {
    if (!locations.value) return;
    void jumpTo(cfiAtOffset(locations.value, offset), byKeyboard ? 'keyboard' : null, offset);
  }

  function returnTo(step: (from: string) => string | null): void {
    if (!position.value) return;
    pending = null;
    const target = step(position.value.cfi);
    if (target !== null) void viewer.value?.goTo(target);
  }

  return {
    position,
    total,
    offset,
    percent,
    sections,
    failed,
    canJumpBack: jumps.canJumpBack,
    canJumpForward: jumps.canJumpForward,
    reset,
    locate,
    relocated,
    jumpTo,
    followLink,
    cancelJump,
    endSearchJumps: jumps.endRun,
    jumpToOffset,
    jumpBack: () => returnTo(jumps.back),
    jumpForward: () => returnTo(jumps.forward)
  };
}
