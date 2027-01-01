import { registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import type { DownloadedFile } from '@/types/source';
import { writeBlobInChunks } from '@/providers/mobile/mobileBookExport';
import { isMissingError } from '@/providers/mobile/mobileCacheFs';
import type { ExternalOpenResult } from '@/providers/platformCapabilities';

const OPENED_COPIES_DIR = 'opened';
const OPENED_COPY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const MIME_TYPES: Record<string, string> = {
  epub: 'application/epub+zip',
  pdf: 'application/pdf'
};

interface ExternalOpenPlugin {
  open(options: { path: string; mimeType: string }): Promise<{ code?: string }>;
}

const ExternalOpen = registerPlugin<ExternalOpenPlugin>('PlainShelfExternalOpen');

function removeCopyDir(name: string): Promise<void> {
  return Filesystem.rmdir({
    path: `${OPENED_COPIES_DIR}/${name}`,
    directory: Directory.Cache,
    recursive: true
  });
}

export async function openMobileFileExternally({ blob, name }: DownloadedFile): Promise<ExternalOpenResult> {
  const mimeType = MIME_TYPES[name.slice(name.lastIndexOf('.') + 1).toLowerCase()];
  if (!mimeType) throw new Error(`${name} is not an EPUB or PDF`);

  const copyDir = crypto.randomUUID();
  const path = `${OPENED_COPIES_DIR}/${copyDir}/${name}`;
  let opened = false;
  try {
    await writeBlobInChunks({ path, directory: Directory.Cache }, blob);
    const { code } = await ExternalOpen.open({ path, mimeType });
    opened = !code;
    return { code, read_only_copy: true };
  } finally {
    if (!opened) await removeCopyDir(copyDir).catch(() => undefined);
  }
}

export async function removeStaleOpenedCopies(now: number = Date.now()): Promise<void> {
  try {
    const { files } = await Filesystem.readdir({ path: OPENED_COPIES_DIR, directory: Directory.Cache });
    const stale = files.filter((file) => now - file.mtime > OPENED_COPY_MAX_AGE_MS);
    await Promise.all(stale.map((file) => removeCopyDir(file.name)));
  } catch (err) {
    if (!isMissingError(err)) console.warn('Failed to clean up opened copies', err);
  }
}
