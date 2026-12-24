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

type SourceFormat = 'txt' | 'md' | 'images' | 'pdf' | 'epub' | 'cbz';

const sourceFormats: readonly string[] = ['txt', 'md', 'images', 'pdf', 'epub', 'cbz'] satisfies SourceFormat[];

export function isSourceFormat(value: unknown): value is SourceFormat {
  return typeof value === 'string' && sourceFormats.includes(value);
}

export function isFileFormat(format: string | undefined): format is 'pdf' | 'epub' | 'cbz' {
  return format === 'pdf' || isArchiveFormat(format);
}

export function isArchiveFormat(format: string | undefined): format is 'epub' | 'cbz' {
  return format === 'epub' || format === 'cbz';
}

export function isPagedFormat(format: string | undefined): format is 'images' | 'pdf' {
  return format === 'images' || format === 'pdf';
}

export function originalFileName(sourceText: string): string | null {
  return sourceText.split(/\r?\n/, 1)[0].trim() || null;
}
