import { computed, type ComputedRef } from 'vue';
import { preferenceRef } from '@/composables/preferenceRef';

export const READER_TYPOGRAPHY_OPTIONS = {
  lineSpacing: ['compact', 'standard', 'relaxed'],
  paragraphSpacing: ['none', 'compact', 'standard', 'relaxed'],
  firstLineIndent: ['none', 'two-characters'],
  pageMargin: ['narrow', 'standard', 'wide'],
  textAlign: ['start', 'justify']
} as const;

type ReaderTypographyField = keyof typeof READER_TYPOGRAPHY_OPTIONS;

type ReaderTypography = {
  [Field in ReaderTypographyField]: (typeof READER_TYPOGRAPHY_OPTIONS)[Field][number];
};

export const READER_TYPOGRAPHY_FIELDS = Object.keys(READER_TYPOGRAPHY_OPTIONS) as ReaderTypographyField[];

const DEFAULT_READER_TYPOGRAPHY: ReaderTypography = {
  lineSpacing: 'standard',
  paragraphSpacing: 'standard',
  firstLineIndent: 'none',
  pageMargin: 'standard',
  textAlign: 'start'
};

const STORAGE_KEYS: Record<ReaderTypographyField, string> = {
  lineSpacing: 'reader-line-spacing',
  paragraphSpacing: 'reader-paragraph-spacing',
  firstLineIndent: 'reader-first-line-indent',
  pageMargin: 'reader-page-margin',
  textAlign: 'reader-text-align'
};

const LINE_HEIGHT = { compact: 1.6, standard: 1.9, relaxed: 2.2 } as const;
const PARAGRAPH_GAP_EM = { none: 0, compact: 0.46, standard: 0.92, relaxed: 1.5 } as const;
const PAGE_MARGIN_SCALE = { narrow: 0.5, standard: 1, wide: 2 } as const;
const FIRST_LINE_INDENT = { none: '0', 'two-characters': '2em' } as const;

export interface ReaderSpacing {
  lineHeight: number;
  paragraphGapEm: number;
}

export function readerSpacing(typography: Readonly<ReaderTypography>): ReaderSpacing {
  return {
    lineHeight: LINE_HEIGHT[typography.lineSpacing],
    paragraphGapEm: PARAGRAPH_GAP_EM[typography.paragraphSpacing]
  };
}

export function readerTypographyStyle(typography: Readonly<ReaderTypography>): Record<string, string> {
  const spacing = readerSpacing(typography);
  return {
    '--reader-line-height': String(spacing.lineHeight),
    '--reader-paragraph-gap': String(spacing.paragraphGapEm),
    '--reader-first-line-indent': FIRST_LINE_INDENT[typography.firstLineIndent],
    '--reader-page-margin-scale': String(PAGE_MARGIN_SCALE[typography.pageMargin]),
    '--reader-text-align': typography.textAlign
  };
}

function fieldPreference<Field extends ReaderTypographyField>(field: Field) {
  type Value = ReaderTypography[Field];
  const options: readonly string[] = READER_TYPOGRAPHY_OPTIONS[field];
  const fallback = DEFAULT_READER_TYPOGRAPHY[field];
  return preferenceRef<Value>(STORAGE_KEYS[field], {
    parse: (raw) => (raw !== null && options.includes(raw) ? (raw as Value) : fallback),
    serialize: (value) => (value === fallback ? null : value)
  });
}

export function useReaderTypography(): {
  typography: ComputedRef<ReaderTypography>;
  isDefaultTypography: ComputedRef<boolean>;
  setTypography: (field: ReaderTypographyField, value: string) => void;
  resetTypography: () => void;
} {
  const lineSpacing = fieldPreference('lineSpacing');
  const paragraphSpacing = fieldPreference('paragraphSpacing');
  const firstLineIndent = fieldPreference('firstLineIndent');
  const pageMargin = fieldPreference('pageMargin');
  const textAlign = fieldPreference('textAlign');
  const setters: Record<ReaderTypographyField, (value: never) => void> = {
    lineSpacing: lineSpacing.set,
    paragraphSpacing: paragraphSpacing.set,
    firstLineIndent: firstLineIndent.set,
    pageMargin: pageMargin.set,
    textAlign: textAlign.set
  };

  const typography = computed<ReaderTypography>(() => ({
    lineSpacing: lineSpacing.value.value,
    paragraphSpacing: paragraphSpacing.value.value,
    firstLineIndent: firstLineIndent.value.value,
    pageMargin: pageMargin.value.value,
    textAlign: textAlign.value.value
  }));

  const isDefaultTypography = computed(() =>
    READER_TYPOGRAPHY_FIELDS.every((field) => typography.value[field] === DEFAULT_READER_TYPOGRAPHY[field])
  );

  function setTypography(field: ReaderTypographyField, value: string): void {
    setters[field](value as never);
  }

  function resetTypography(): void {
    for (const field of READER_TYPOGRAPHY_FIELDS) setTypography(field, DEFAULT_READER_TYPOGRAPHY[field]);
  }

  return { typography, isDefaultTypography, setTypography, resetTypography };
}
