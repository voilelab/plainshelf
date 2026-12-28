import { fileExtension } from '@/types/source';

export function readSelectedFiles(event: Event): File[] {
  const target = event.target as HTMLInputElement;
  return Array.from(target.files ?? []);
}

export function hasFileTransfer(dataTransfer: DataTransfer | null | undefined): boolean {
  return Array.from(dataTransfer?.types ?? []).includes('Files');
}

export function readDroppedFiles(event: DragEvent): File[] {
  return Array.from(event.dataTransfer?.files ?? []);
}

export function basenameFromPath(path: string): string {
  const segments = path.split(/[/\\]/);
  return segments[segments.length - 1] || path;
}

export function deriveTitleFromFilename(filename: string): string {
  const normalizedFilename = filename.trim();
  if (normalizedFilename.length === 0) {
    return filename;
  }

  const title = normalizedFilename.slice(0, normalizedFilename.length - fileExtension(normalizedFilename).length).trim();
  return title.length > 0 ? title : normalizedFilename;
}
