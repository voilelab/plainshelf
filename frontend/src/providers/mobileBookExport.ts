import { Directory, Filesystem } from '@capacitor/filesystem';
import type { DownloadedFile } from '@/types/source';

const WRITE_CHUNK_BYTES = 768 * 1024;

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function writeBlobInChunks(target: { path: string; directory: Directory }, blob: Blob): Promise<void> {
  await Filesystem.writeFile({
    ...target,
    data: await toBase64(blob.slice(0, WRITE_CHUNK_BYTES)),
    recursive: true
  });
  for (let start = WRITE_CHUNK_BYTES; start < blob.size; start += WRITE_CHUNK_BYTES) {
    await Filesystem.appendFile({ ...target, data: await toBase64(blob.slice(start, start + WRITE_CHUNK_BYTES)) });
  }
}

export async function exportMobileFile({ blob, name }: DownloadedFile): Promise<string> {
  const path = `PlainShelf/${name}`;
  const target = { path, directory: Directory.Documents };
  try {
    await writeBlobInChunks(target, blob);
  } catch (err) {
    await Filesystem.deleteFile(target).catch(() => undefined);
    throw err;
  }
  return `Documents/${path}`;
}
