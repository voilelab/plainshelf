import type { LocationQuery, RouteLocationRaw } from 'vue-router';
import { searchFilter } from '@/composables/bookFilters/registry';
import { booksRouteForFolderPath } from '@/utils/folders';

export function folderRouteKeepingSearch(folder: string, query: LocationQuery): RouteLocationRaw {
  const target = booksRouteForFolderPath(folder);
  return { ...target, query: { ...target.query, ...searchFilter.serialize(searchFilter.parse(query)) } };
}
