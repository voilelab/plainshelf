import { computed, ref } from 'vue';

const MAX_JUMPS = 100;

export function useReadingJumps() {
  const behind = ref<number[]>([]);
  const ahead = ref<number[]>([]);
  let landing: number | null = null;

  function record(from: number, to: number, extendsPrevious = false): void {
    if (from === to) return;
    const extending = extendsPrevious && behind.value.length > 0 && from === landing;
    if (!extending) behind.value = [...behind.value, from].slice(-MAX_JUMPS);
    ahead.value = [];
    landing = to;
  }

  function back(from: number): number | null {
    const target = behind.value.at(-1);
    if (target === undefined) return null;
    behind.value = behind.value.slice(0, -1);
    ahead.value = [...ahead.value, from];
    landing = null;
    return target;
  }

  function forward(from: number): number | null {
    const target = ahead.value.at(-1);
    if (target === undefined) return null;
    ahead.value = ahead.value.slice(0, -1);
    behind.value = [...behind.value, from];
    landing = null;
    return target;
  }

  function clear(): void {
    behind.value = [];
    ahead.value = [];
    landing = null;
  }

  return {
    canJumpBack: computed(() => behind.value.length > 0),
    canJumpForward: computed(() => ahead.value.length > 0),
    record,
    back,
    forward,
    clear
  };
}
