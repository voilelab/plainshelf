import type { BookFormat, EpubImportStrategy } from '@/types/book';

export interface SourceMeta {
  schema_version?: number;
  id: string;
  created_at: string;
  comment: string;
  md5_hash: string;
  format?: BookFormat;
  line_count?: number;
  char_count?: number;
  size_bytes?: number;
  page_direction?: PageDirection;
  page_list?: SourcePageList;
}

export interface DownloadedFile {
  blob: Blob;
  name: string;
}

export interface CreateSourceOptions {
  content?: string;
  format?: 'txt' | 'md';
  comment?: string;
  setCurrent?: boolean;
}

export interface DeriveSourceOptions {
  strategy?: EpubImportStrategy;
  setCurrent?: boolean;
}

export type DerivableFormat = 'epub' | 'cbz' | 'fb2';

export interface SourcePage {
  name: string;
  missing: boolean;
}

export interface SourcePageList {
  pages: SourcePage[];
  unlisted: string[];
  md5_hash?: string;
}

export type PageDirection = 'ltr' | 'rtl' | 'ttb';

const pageDirections: readonly string[] = ['ltr', 'rtl', 'ttb'] satisfies PageDirection[];

export function isPageDirection(value: unknown): value is PageDirection {
  return typeof value === 'string' && pageDirections.includes(value);
}

type SourceFormat = 'txt' | 'md' | 'images' | 'pdf' | 'epub' | 'cbz' | 'file';

const sourceFormats: readonly string[] = ['txt', 'md', 'images', 'pdf', 'epub', 'cbz', 'file'] satisfies SourceFormat[];

export function isSourceFormat(value: unknown): value is SourceFormat {
  return typeof value === 'string' && sourceFormats.includes(value);
}

export function isFileFormat(format: string | undefined): format is 'pdf' | 'epub' | 'cbz' | 'file' {
  return format === 'pdf' || format === 'file' || isArchiveFormat(format);
}

export function isArchiveFormat(format: string | undefined): format is 'epub' | 'cbz' {
  return format === 'epub' || format === 'cbz';
}

export function isReadableFormat(format: string | undefined): boolean {
  return format !== 'file' && !isArchiveFormat(format);
}

export function isPagedFormat(format: string | undefined): format is 'images' | 'pdf' {
  return format === 'images' || format === 'pdf';
}

export function originalFileName(sourceText: string): string | null {
  return sourceText.split(/\r?\n/, 1)[0].trim() || null;
}

export const fb2Extensions: readonly string[] = ['.fb2', '.fb2.zip', '.fbz'];

export function isFB2File(name: string): boolean {
  return fb2Extensions.includes(fileExtension(name).toLowerCase());
}

export function fileExtension(name: string): string {
  return /\.fb2\.zip$|\.[^.]*$/i.exec(name)?.[0] ?? '';
}
