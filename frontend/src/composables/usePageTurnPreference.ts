import { ref } from 'vue';
import { getPreference, setPreference, subscribePreference } from '@/storage/preferences';

const STORAGE_KEY = 'reader-page-turn-animation';

function readStored(): boolean {
  return getPreference(STORAGE_KEY) !== 'false';
}

const animatePageTurns = ref<boolean>(readStored());

subscribePreference(STORAGE_KEY, (value) => {
  animatePageTurns.value = value !== 'false';
});

export function setAnimatePageTurns(value: boolean): void {
  animatePageTurns.value = value;
  setPreference(STORAGE_KEY, value ? 'true' : 'false');
}

export function usePageTurnPreference() {
  return {
    animatePageTurns,
    setAnimatePageTurns
  };
}
