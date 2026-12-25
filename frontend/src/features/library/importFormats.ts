import { fileExtension } from '@/types/source';

const readableFormats = ['epub', 'pdf', 'cbz', 'txt', 'md'] as const;

export type ImportFormat = (typeof readableFormats)[number] | 'file' | 'other';

export const importFormatOrder: readonly ImportFormat[] = [...readableFormats, 'file', 'other'];

const originalExtensions = [
  '.mobi', '.prc', '.azw', '.azw3', '.azw4', '.kfx',
  '.fb2', '.fb2.zip', '.fbz',
  '.kepub',
  '.cbr', '.cb7', '.cbt',
  '.djvu', '.docx'
];

const importExtensions = [...readableFormats.map((format) => `.${format}`), ...originalExtensions];

export const importExtensionList = importExtensions.join(', ');

export const importAccept = [
  ...importExtensions,
  '.zip',
  'text/plain',
  'text/markdown',
  'application/epub+zip',
  'application/vnd.comicbook+zip',
  'application/x-cbz',
  'application/pdf'
].join(',');

export function importFormatOf(filename: string): ImportFormat {
  const extension = fileExtension(filename.trim()).toLowerCase();
  if (originalExtensions.includes(extension)) return 'file';
  return readableFormats.find((format) => `.${format}` === extension) ?? 'other';
}
