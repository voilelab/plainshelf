import { computed, ref, shallowRef } from 'vue';
import { useReadingJumps } from '@/features/reader/composables/useReadingJumps';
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
  byKeyboard: boolean;
  offset: number | null;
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
    if (pending) {
      jumps.record(pending.from, next.cfi, pending.byKeyboard ? 'keyboard' : null);
      chosenOffset.value = pending.offset;
      pending = null;
    } else if (next.cfi !== position.value?.cfi) {
      chosenOffset.value = null;
    }
    position.value = next;
  }

  function startJump(offset: number | null = null, byKeyboard = false): void {
    if (position.value) pending = { from: position.value.cfi, byKeyboard, offset };
  }

  function cancelJump(): void {
    pending = null;
  }

  function startTurn(): void {
    pending = null;
    jumps.endRun();
  }

  function jumpToOffset(offset: number, byKeyboard: boolean): void {
    if (!locations.value) return;
    startJump(offset, byKeyboard);
    void viewer.value?.goTo(cfiAtOffset(locations.value, offset));
  }

  function jumpToTarget(target: string): void {
    startJump();
    void viewer.value?.goTo(target);
  }

  function returnTo(step: (from: string) => string | null): void {
    if (!position.value) return;
    pending = null;
    const target = step(position.value.cfi);
    if (target !== null) void viewer.value?.goTo(target);
  }

  return {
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
    startJump,
    cancelJump,
    startTurn,
    jumpToOffset,
    jumpToTarget,
    jumpBack: () => returnTo(jumps.back),
    jumpForward: () => returnTo(jumps.forward)
  };
}
