/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_READER_LAUNCH_MODE,
  parseReaderLaunchMode
} from './useReaderLaunchPreference';

describe('parseReaderLaunchMode', () => {
  it('defaults to opening a new reader when never set', () => {
    expect(parseReaderLaunchMode(null)).toBe('new-reader');
    expect(DEFAULT_READER_LAUNCH_MODE).toBe('new-reader');
  });

  it('falls back to the default on an unknown stored value', () => {
    expect(parseReaderLaunchMode('sideways')).toBe('new-reader');
    expect(parseReaderLaunchMode('')).toBe('new-reader');
  });
});
