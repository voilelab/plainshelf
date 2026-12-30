import { ApiError } from '@/api/client';
import { t } from '@/i18n';
import { importExtensionList, importFormatOf } from '@/features/library/importFormats';
import { connectionErrorKey } from '@/utils/connectionError';

export const UNSUPPORTED_IMPORT_TYPE = 'IMPORT_UNSUPPORTED_TYPE';

const REASON_KEYS: Record<string, string> = {
  IMPORT_FILE_DAMAGED: 'damaged',
  IMPORT_FILE_TOO_LARGE: 'tooLarge',
  IMPORT_CONTENT_TOO_LARGE: 'contentTooLarge',
  IMPORT_NOT_COMIC: 'notComic',
  IMPORT_UNSUPPORTED_ENCODING: 'encoding',
  [UNSUPPORTED_IMPORT_TYPE]: 'unsupportedExtension'
};

export function describeImportFailure(err: unknown, filename: string): string {
  const reason = err instanceof ApiError ? REASON_KEYS[err.code ?? ''] : undefined;
  if (err instanceof ApiError && reason) {
    return t(`libraryForms.importBook.errors.${reason}`, {
      ...err.params,
      format: importFormatOf(filename).toUpperCase(),
      extensions: importExtensionList
    });
  }
  return t(connectionErrorKey(err) ?? 'libraryForms.importBook.errors.unknown');
}
