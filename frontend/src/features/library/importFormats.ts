import { fb2Extensions, fileExtension, isFB2File } from '@/types/source';

const readableFormats = ['epub', 'pdf', 'cbz', 'txt', 'md'] as const;

export type ImportFormat = (typeof readableFormats)[number] | 'fb2' | 'file' | 'other';

export const importFormatOrder: readonly Exclude<ImportFormat, 'other'>[] = [...readableFormats, 'fb2', 'file'];

const originalExtensions = [
  '.mobi', '.prc', '.azw', '.azw3', '.azw4', '.kfx',
  '.kepub',
  '.cbr', '.cb7', '.cbt',
  '.djvu', '.docx'
];

const importExtensions = [...readableFormats.map((format) => `.${format}`), ...fb2Extensions, ...originalExtensions];

export const importExtensionList = importExtensions.join(', ');

const importAcceptTypes = [
  ...importExtensions,
  '.zip',
  'text/plain',
  'text/markdown',
  'application/epub+zip',
  'application/vnd.comicbook+zip',
  'application/x-cbz',
  'application/pdf'
];

export function importAccept(filePickerMatchesByMime = false): string {
  return [...importAcceptTypes, ...(filePickerMatchesByMime ? ['application/octet-stream'] : [])].join(',');
}

export function canImport(filename: string): boolean {
  return importFormatOf(filename) !== 'other';
}

export function importFormatOf(filename: string): ImportFormat {
  if (isFB2File(filename.trim())) return 'fb2';
  const extension = fileExtension(filename.trim()).toLowerCase();
  if (originalExtensions.includes(extension)) return 'file';
  return readableFormats.find((format) => `.${format}` === extension) ?? 'other';
}
