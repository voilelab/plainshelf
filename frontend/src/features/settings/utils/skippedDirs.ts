import type { SkippedDir } from '@/api/skippedDirs';

export function splitSkippedDirs(dirs: SkippedDir[]): { withBooks: SkippedDir[]; rest: SkippedDir[] } {
  const withBooks = dirs.filter((dir) => (dir.books ?? 0) > 0);
  withBooks.sort((a, b) => (b.books ?? 0) - (a.books ?? 0));
  return { withBooks, rest: dirs.filter((dir) => !((dir.books ?? 0) > 0)) };
}

export function skippedDirPath(dir: SkippedDir): string {
  return dir.folder.length === 0 ? '/' : dir.folder.join('/');
}
