import { booleanPreference, preferenceRef } from './preferenceRef';

type ReadingMode = 'scroll' | 'pages';

const animatePageTurns = preferenceRef('reader-page-turn-animation', booleanPreference(true));
const readingMode = preferenceRef<ReadingMode>('reader-reading-mode', {
  parse: (raw) => (raw === 'pages' ? 'pages' : 'scroll'),
  serialize: (value) => value
});

export function setAnimatePageTurns(value: boolean): void {
  animatePageTurns.set(value);
}

export function setReadingMode(value: ReadingMode): void {
  readingMode.set(value);
}

export function usePageTurnPreference() {
  return {
    animatePageTurns: animatePageTurns.value,
    setAnimatePageTurns,
    readingMode: readingMode.value,
    setReadingMode
  };
}
