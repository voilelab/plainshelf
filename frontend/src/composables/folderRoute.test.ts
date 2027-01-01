import { describe, expect, it } from 'vitest';
import { folderRouteKeepingSearch } from './folderRoute';

describe('folderRouteKeepingSearch', () => {
  it('carries the search and drops the previous folder and page', () => {
    expect(folderRouteKeepingSearch('essay', { search: 'moon', folders: 'fiction', page: '3' })).toEqual({
      path: '/books',
      query: { folders: 'essay', page: '1', search: 'moon' }
    });
  });
});
