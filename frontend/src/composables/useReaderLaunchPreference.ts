import { preferenceRef } from './preferenceRef';

const READER_LAUNCH_MODES = ['new-reader', 'in-window'] as const;

export type ReaderLaunchMode = (typeof READER_LAUNCH_MODES)[number];

export const DEFAULT_READER_LAUNCH_MODE: ReaderLaunchMode = 'new-reader';

export function parseReaderLaunchMode(rawValue: string | null): ReaderLaunchMode {
  if (rawValue && (READER_LAUNCH_MODES as readonly string[]).includes(rawValue)) {
    return rawValue as ReaderLaunchMode;
  }
  return DEFAULT_READER_LAUNCH_MODE;
}

const launchMode = preferenceRef('reader-launch-mode', {
  parse: parseReaderLaunchMode,
  serialize: (mode) => mode
});

export function getReaderLaunchMode(): ReaderLaunchMode {
  return launchMode.reload();
}

export function setReaderLaunchMode(mode: ReaderLaunchMode): void {
  launchMode.set(mode);
}

export function useReaderLaunchPreference() {
  return {
    mode: launchMode.value,
    setMode: setReaderLaunchMode
  };
}
