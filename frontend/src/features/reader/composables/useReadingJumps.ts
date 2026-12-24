import { computed, ref } from 'vue';

const MAX_JUMPS = 100;

type JumpRun = 'keyboard' | 'search';

export function useReadingJumps() {
  const behind = ref<number[]>([]);
  const ahead = ref<number[]>([]);
  let run: { kind: JumpRun; landing: number } | null = null;

  function record(from: number, to: number, kind: JumpRun | null = null): void {
    if (from === to) return;
    const extending = run !== null && run.kind === kind && (kind === 'search' || run.landing === from);
    if (!extending) behind.value = [...behind.value, from].slice(-MAX_JUMPS);
    ahead.value = [];
    run = kind && { kind, landing: to };
  }

  function back(from: number): number | null {
    const target = behind.value.at(-1);
    if (target === undefined) return null;
    behind.value = behind.value.slice(0, -1);
    ahead.value = [...ahead.value, from];
    run = null;
    return target;
  }

  function forward(from: number): number | null {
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
