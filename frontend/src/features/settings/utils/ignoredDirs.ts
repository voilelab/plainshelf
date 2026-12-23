import type { IgnoredDir } from '@/api/ignoredDirs';

export function missingDefaults(dirs: IgnoredDir[], defaults: IgnoredDir[]): string[] {
  const names = new Set(dirs.map((dir) => dir.name.trim().toLowerCase()));
  return defaults.filter((dir) => !names.has(dir.name.toLowerCase())).map((dir) => dir.name);
}

export function sameIgnoredDirs(a: IgnoredDir[], b: IgnoredDir[]): boolean {
  return a.length === b.length && a.every((dir, i) => dir.name === b[i].name && dir.reason === b[i].reason);
}

export function trimIgnoredDirs(dirs: IgnoredDir[]): IgnoredDir[] {
  return dirs.map((dir) => ({ name: dir.name.trim(), reason: dir.reason.trim() }));
}
