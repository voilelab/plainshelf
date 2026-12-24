import { Directory, Filesystem } from '@capacitor/filesystem';
import type { DownloadedFile } from '@/types/source';

const EXPORT_CHUNK_BYTES = 768 * 1024;

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function exportMobileFile({ blob, name }: DownloadedFile): Promise<string> {
  const path = `PlainShelf/${name}`;
  const target = { path, directory: Directory.Documents };
  try {
    await Filesystem.writeFile({
      ...target,
      data: await toBase64(blob.slice(0, EXPORT_CHUNK_BYTES)),
      recursive: true
    });
    for (let start = EXPORT_CHUNK_BYTES; start < blob.size; start += EXPORT_CHUNK_BYTES) {
      await Filesystem.appendFile({ ...target, data: await toBase64(blob.slice(start, start + EXPORT_CHUNK_BYTES)) });
    }
  } catch (err) {
    await Filesystem.deleteFile(target).catch(() => undefined);
    throw err;
  }
  return `Documents/${path}`;
}
