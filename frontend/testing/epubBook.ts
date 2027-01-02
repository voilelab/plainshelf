import type { Book } from '@likecoin/epub-ts';

export function bookOf(files: Record<string, string | null>): Book {
  const sections = Object.keys(files).map((href, index) => ({
    index, href, url: href, linear: true, mediaType: 'application/xhtml+xml', cfiBase: `/6/${(index + 1) * 2}`
  }));
  return {
    spine: {
      each: (visit: (section: unknown) => void) => sections.forEach(visit),
      get: (target: string) => sections.find(({ href }) => href === target.split('#')[0]) ?? null
    },
    load: async (url: string) => {
      const body = files[url];
      if (body === null) throw new Error('missing');
      return new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`,
        'application/xhtml+xml'
      );
    }
  } as unknown as Book;
}
