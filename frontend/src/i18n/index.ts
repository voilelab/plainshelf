import { ref } from 'vue';
import en from '@/i18n/locales/en';
import zhHant from '@/i18n/locales/zh-Hant';
import { getPreference, setPreference } from '@/storage/preferences';

interface Messages {
  [key: string]: string | Messages;
}

const SUPPORTED_LOCALES = ['en', 'zh-Hant'] as const;
type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

const FALLBACK_LOCALE: SupportedLocale = 'en';
const LOCALE_STORAGE_KEY = 'plainshelf.locale';

const MESSAGES: Record<SupportedLocale, Messages> = {
  en,
  'zh-Hant': zhHant
};

function isSupportedLocale(value: string): value is SupportedLocale {
  return SUPPORTED_LOCALES.includes(value as SupportedLocale);
}

function normalizeLocale(value: unknown): SupportedLocale | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalized = value.trim();
  if (!normalized) {
    return undefined;
  }

  if (isSupportedLocale(normalized)) {
    return normalized;
  }

  const lower = normalized.toLowerCase();

  if (lower.startsWith('en')) {
    return 'en';
  }

  if (
    lower.startsWith('zh-hant') ||
    lower.startsWith('zh-tw') ||
    lower.startsWith('zh-hk') ||
    lower.startsWith('zh-mo')
  ) {
    return 'zh-Hant';
  }

  return undefined;
}

interface PluralMessage {
  one?: string;
  other: string;
}

function isPluralMessage(value: unknown): value is PluralMessage {
  return !!value && typeof value === 'object' && typeof (value as PluralMessage).other === 'string';
}

function getByPath(
  messages: Messages,
  path: string,
  locale: SupportedLocale,
  params?: Record<string, string | number>
): string | undefined {
  const parts = path.split('.');
  let cursor: unknown = messages;

  for (const part of parts) {
    if (!cursor || typeof cursor !== 'object' || !(part in cursor)) {
      return undefined;
    }
    cursor = (cursor as Record<string, unknown>)[part];
  }

  if (typeof cursor === 'string') {
    return cursor;
  }
  if (!isPluralMessage(cursor)) {
    return undefined;
  }
  const count = params?.count;
  if (typeof count !== 'number') {
    return cursor.other;
  }
  const category = new Intl.PluralRules(locale).select(count) as keyof PluralMessage;
  return cursor[category] ?? cursor.other;
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) {
    return template;
  }

  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = params[key];
    return value === undefined ? `{${key}}` : String(value);
  });
}

function getStoredLocale(): SupportedLocale | undefined {
  return normalizeLocale(getPreference(LOCALE_STORAGE_KEY));
}

function getBrowserLocale(): SupportedLocale | undefined {
  if (typeof navigator === 'undefined') {
    return undefined;
  }

  const languages = Array.isArray(navigator.languages) ? navigator.languages : [];
  for (const candidate of languages) {
    const normalized = normalizeLocale(candidate);
    if (normalized) {
      return normalized;
    }
  }

  return normalizeLocale(navigator.language);
}

function resolveInitialLocale(): SupportedLocale {
  return getStoredLocale() ?? getBrowserLocale() ?? FALLBACK_LOCALE;
}

const localeRef = ref<SupportedLocale>(resolveInitialLocale());

function applyDocumentLanguage(locale: SupportedLocale): void {
  if (typeof document === 'undefined') {
    return;
  }

  document.documentElement.lang = locale;
}

applyDocumentLanguage(localeRef.value);

function persistLocale(locale: SupportedLocale): void {
  setPreference(LOCALE_STORAGE_KEY, locale);
}

export function setLocale(locale: SupportedLocale): void {
  if (localeRef.value === locale) {
    return;
  }

  localeRef.value = locale;
  persistLocale(locale);
  applyDocumentLanguage(locale);
}

export function t(key: string, params?: Record<string, string | number>): string {
  const value =
    getByPath(MESSAGES[localeRef.value], key, localeRef.value, params) ??
    getByPath(MESSAGES[FALLBACK_LOCALE], key, FALLBACK_LOCALE, params) ??
    key;
  return interpolate(value, params);
}

export function useI18n() {
  return {
    locale: localeRef,
    setLocale,
    t,
    supportedLocales: SUPPORTED_LOCALES
  };
}
