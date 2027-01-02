import { computed, shallowRef } from 'vue';

const MAX_JUMPS = 100;

export type JumpRun = 'keyboard' | 'search';

export function useReadingJumps<T = number>() {
  const behind = shallowRef<T[]>([]);
  const ahead = shallowRef<T[]>([]);
  let run: { kind: JumpRun; landing: T } | null = null;

  function record(from: T, to: T, kind: JumpRun | null = null): void {
    if (from === to) return;
    const extending = run !== null && run.kind === kind && (kind === 'search' || run.landing === from);
    if (!extending) behind.value = [...behind.value, from].slice(-MAX_JUMPS);
    ahead.value = [];
    run = kind && { kind, landing: to };
  }

  function back(from: T): T | null {
    const target = behind.value.at(-1);
    if (target === undefined) return null;
    behind.value = behind.value.slice(0, -1);
    ahead.value = [...ahead.value, from];
    run = null;
    return target;
  }

  function forward(from: T): T | null {
    const target = ahead.value.at(-1);
    if (target === undefined) return null;
    ahead.value = ahead.value.slice(0, -1);
    behind.value = [...behind.value, from];
    run = null;
    return target;
  }

  function endRun(): void {
    run = null;
  }

  function clear(): void {
    behind.value = [];
    ahead.value = [];
    run = null;
  }

  return {
    canJumpBack: computed(() => behind.value.length > 0),
    canJumpForward: computed(() => ahead.value.length > 0),
    record,
    back,
    forward,
    endRun,
    clear
  };
}
