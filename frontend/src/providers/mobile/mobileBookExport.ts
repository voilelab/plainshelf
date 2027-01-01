import { Directory, Filesystem } from '@capacitor/filesystem';
import { isMissingError } from '@/providers/mobile/mobileCacheFs';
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

type DocumentsFile = { path: string; directory: Directory };

function documentsFile(name: string): DocumentsFile {
  return { path: `PlainShelf/${name}`, directory: Directory.Documents };
}

function moveFile(from: DocumentsFile, to: DocumentsFile): Promise<void> {
  return Filesystem.rename({
    from: from.path,
    directory: from.directory,
    to: to.path,
    toDirectory: to.directory
  });
}

function removeIfPossible(file: DocumentsFile): Promise<void> {
  return Filesystem.deleteFile(file).catch(() => undefined);
}

async function moveExistingAside(target: DocumentsFile, aside: DocumentsFile): Promise<boolean> {
  try {
    await moveFile(target, aside);
    return true;
  } catch (err) {
    if (isMissingError(err)) return false;
    await removeIfPossible(aside);
    throw err;
  }
}

// @capacitor/filesystem 8.1.3 on Android deletes the destination of a rename
// before it renames (renameFile in ionfilesystem-android 1.1.0), so a failed
// rename over an existing file loses that file.
async function replaceFile(target: DocumentsFile, replacement: DocumentsFile, aside: DocumentsFile): Promise<void> {
  const hadExisting = await moveExistingAside(target, aside);
  try {
    await moveFile(replacement, target);
  } catch (err) {
    await (hadExisting ? moveFile(aside, target).catch(() => undefined) : removeIfPossible(target));
    throw err;
  }
  if (hadExisting) await removeIfPossible(aside);
}

export async function exportMobileFile({ blob, name }: DownloadedFile): Promise<string> {
  const target = documentsFile(name);
  const attempt = crypto.randomUUID().slice(0, 8);
  const partial = documentsFile(`${name}.${attempt}.part`);
  try {
    await writeBlobInChunks(partial, blob);
    await replaceFile(target, partial, documentsFile(`${name}.${attempt}.previous`));
  } catch (err) {
    await removeIfPossible(partial);
    throw err;
  }
  return `Documents/${target.path}`;
}
