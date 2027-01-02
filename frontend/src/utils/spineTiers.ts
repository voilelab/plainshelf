import type { Book } from '@/types/book';
import {
  buildFolderTreeNodes,
  flattenFolderTreePaths,
  getFolderPath,
  ROOT_FOLDER_FILTER,
  type FolderMetadata
} from './folders';

interface SpineTierBooks {
  path: string;
  books: Book[];
}

export function groupBooksByFolder(books: readonly Book[], metadata: FolderMetadata): SpineTierBooks[] {
  const byFolder = new Map<string, Book[]>();
  for (const book of books) {
    const path = getFolderPath(book) || ROOT_FOLDER_FILTER;
    const tier = byFolder.get(path);
    if (tier) tier.push(book);
    else byFolder.set(path, [book]);
  }

  const folders = [...byFolder.keys()].filter((path) => path !== ROOT_FOLDER_FILTER);
  const ordered = flattenFolderTreePaths(buildFolderTreeNodes(folders, metadata)).map(({ path }) => path);
  return [ROOT_FOLDER_FILTER, ...ordered].flatMap((path) => {
    const tier = byFolder.get(path);
    return tier ? [{ path, books: tier }] : [];
  });
}
