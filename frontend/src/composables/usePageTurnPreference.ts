import { ref } from 'vue';
import { getPreference, setPreference, subscribePreference } from '@/storage/preferences';

const STORAGE_KEY = 'reader-page-turn-animation';
const READING_MODE_STORAGE_KEY = 'reader-reading-mode';

type ReadingMode = 'scroll' | 'pages';

function readStored(): boolean {
  return getPreference(STORAGE_KEY) !== 'false';
}

function parseReadingMode(value: string | null): ReadingMode {
  return value === 'pages' ? 'pages' : 'scroll';
}

const animatePageTurns = ref<boolean>(readStored());
const readingMode = ref<ReadingMode>(parseReadingMode(getPreference(READING_MODE_STORAGE_KEY)));

subscribePreference(STORAGE_KEY, (value) => {
  animatePageTurns.value = value !== 'false';
});

subscribePreference(READING_MODE_STORAGE_KEY, (value) => {
  readingMode.value = parseReadingMode(value);
});

export function setAnimatePageTurns(value: boolean): void {
  animatePageTurns.value = value;
  setPreference(STORAGE_KEY, value ? 'true' : 'false');
}

export function setReadingMode(value: ReadingMode): void {
  readingMode.value = parseReadingMode(value);
  setPreference(READING_MODE_STORAGE_KEY, readingMode.value);
}

export function usePageTurnPreference() {
  return {
    animatePageTurns,
    setAnimatePageTurns,
    readingMode,
    setReadingMode
  };
}
