import coverUrl from '@/assets/icon-192.png';
import type { Book } from '@/types/book';

const SAMPLE_DATE = '2026-01-15';

function sampleBook(id: string, title: string, details: Partial<Book> = {}): Book {
  return {
    id,
    title,
    authors: ['Sample Author'],
    tags: [],
    folders: ['Samples'],
    language: 'en',
    updated_at: SAMPLE_DATE,
    ...details
  };
}

export const SELECTED_SAMPLE_ID = 'catalog-selected';

export const SAMPLE_BOOKS: Book[] = [
  sampleBook('catalog-cover', 'Book with a cover', {
    cover_url: coverUrl,
    comment: 'A short summary that shows how body text sits under the title.'
  }),
  sampleBook(SELECTED_SAMPLE_ID, 'Selected book in a series', {
    series: { name: 'Sample Series', index: 2 }
  }),
  sampleBook('catalog-long', 'A book whose title is long enough to wrap and then be cut off after two lines', {
    comment: 'A long summary that keeps going past the space it is given. '.repeat(6),
    folders: ['Samples', 'A nested folder', 'Another nested folder'],
    nsfw: true
  }),
  sampleBook('catalog-bare', 'Book without details', {
    authors: [],
    folders: [],
    language: undefined,
    updated_at: undefined
  }),
  sampleBook('catalog-downloaded', 'Downloaded book', { download_state: 'downloaded' }),
  sampleBook('catalog-update', 'Book with an update', { download_state: 'update_available' }),
  sampleBook('catalog-downloading', 'Downloading book', { download_state: 'downloading' }),
  sampleBook('catalog-failed', 'Failed download', { download_state: 'failed' })
];
