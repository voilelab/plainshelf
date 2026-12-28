import type { ShelfInfo } from '@/api/shelves';
import { t } from '@/i18n';

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

export function shelfOriginLabels(
  shelves: Pick<ShelfInfo, 'id' | 'name' | 'kind'>[],
  remoteURLs: ReadonlyMap<string, string>
): Map<string, string> {
  const remotes = shelves
    .filter((shelf) => shelf.kind === 'virtual' || remoteURLs.has(shelf.id))
    .map(({ id, name }) => ({ id, name, host: hostOf(remoteURLs.get(id) ?? '') }));

  return new Map(
    remotes.map(({ id, name, host }) => {
      const ambiguous = remotes.some(
        (other) => other.id !== id && other.name === name && other.host === host
      );
      const parts = [t('layout.shelf.remote'), host, ambiguous ? id : ''];
      return [id, parts.filter(Boolean).join(' · ')];
    })
  );
}
