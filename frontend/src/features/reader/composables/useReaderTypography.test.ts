// @vitest-environment jsdom
import { effectScope } from 'vue';
import { beforeEach, describe, expect, it } from 'vitest';
import { readerTypographyStyle, useReaderTypography } from './useReaderTypography';

function setup() {
  const scope = effectScope();
  return { scope, settings: scope.run(() => useReaderTypography())! };
}

const defaults = {
  lineSpacing: 'standard',
  paragraphSpacing: 'standard',
  firstLineIndent: 'none',
  pageMargin: 'standard',
  textAlign: 'start'
};

const chosen = [
  ['lineSpacing', 'reader-line-spacing', 'relaxed'],
  ['paragraphSpacing', 'reader-paragraph-spacing', 'none'],
  ['firstLineIndent', 'reader-first-line-indent', 'two-characters'],
  ['pageMargin', 'reader-page-margin', 'wide'],
  ['textAlign', 'reader-text-align', 'justify']
] as const;

describe('useReaderTypography', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps the original look when nothing is stored', () => {
    const { scope, settings } = setup();
    expect(settings.isDefaultTypography.value).toBe(true);
    expect(readerTypographyStyle(settings.typography.value)).toEqual({
      '--reader-line-height': '1.9',
      '--reader-paragraph-gap': '0.92',
      '--reader-first-line-indent': '0',
      '--reader-page-margin-scale': '1',
      '--reader-text-align': 'start'
    });
    scope.stop();
  });

  it.each(chosen)('reopens with the stored %s', (field, key, value) => {
    const first = setup();
    first.settings.setTypography(field, value);
    expect(window.localStorage.getItem(key)).toBe(value);
    first.scope.stop();

    const reopened = setup();
    expect(reopened.settings.typography.value).toEqual({ ...defaults, [field]: value });
    expect(reopened.settings.isDefaultTypography.value).toBe(false);
    reopened.scope.stop();
  });

  it.each(['', '2.2', 'Relaxed', 'toString'])('falls back to the defaults for the stored value %j', (raw) => {
    for (const [, key] of chosen) window.localStorage.setItem(key, raw);
    const { scope, settings } = setup();
    expect(settings.typography.value).toEqual(defaults);
    scope.stop();
  });

  it('resets layout in every open reader without touching font or theme', () => {
    window.localStorage.setItem('reader-font-size', '26');
    window.localStorage.setItem('reader-font-family', 'noto-serif-tc');
    window.localStorage.setItem('reader-theme', 'dark');
    const first = setup();
    const second = setup();
    for (const [field, , value] of chosen) first.settings.setTypography(field, value);
    expect(second.settings.typography.value).toEqual(first.settings.typography.value);
    expect(second.settings.isDefaultTypography.value).toBe(false);

    second.settings.resetTypography();

    expect(first.settings.typography.value).toEqual(defaults);
    expect({ ...window.localStorage }).toEqual({
      'reader-font-size': '26',
      'reader-font-family': 'noto-serif-tc',
      'reader-theme': 'dark'
    });
    first.scope.stop();
    second.scope.stop();
  });
});
