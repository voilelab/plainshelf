import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const MARKERS = [
  { text: 'The Quiet River', source: 'src/api/mocks/books.ts' },
  { text: 'picsum.photos/seed', source: 'src/api/mocks/books.ts' },
  { text: 'Target folder already contains a folder with this name', source: 'src/api/mocks/folders.ts' },
  { text: 'mock-taskchain-', source: 'src/api/mocks/taskchains.ts' },
  { text: 'Mock source', source: 'src/api/sources.ts' },
  { text: 'in mock API mode', source: 'src/api/sources.ts' },
  { text: 'Default Shelf', source: 'src/api/shelves.ts' },
  { text: '@eaDir', source: 'src/api/ignoredDirs.ts' },
  { text: '@eaDir', source: 'src/api/skippedDirs.ts' }
];

export async function findStaleMarkers(base = '.', markers = MARKERS) {
  const stale = [];
  for (const { text, source } of markers) {
    const content = await readFile(join(base, source), 'utf8').catch(() => '');
    if (!content.includes(text)) stale.push(`"${text}" is not in ${source}`);
  }
  return stale;
}

export async function findMockContent(dist = 'dist', markers = MARKERS) {
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  const scripts = entries
    .filter((entry) => entry.isFile() && /\.m?js$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
  if (scripts.length === 0) throw new Error(`No JavaScript found in ${dist}; build the frontend first.`);

  const texts = [...new Set(markers.map(({ text }) => text))];
  const found = [];
  for (const path of scripts) {
    const content = await readFile(path, 'utf8');
    for (const text of texts) {
      if (content.includes(text)) found.push(`${relative(dist, path)} contains "${text}"`);
    }
  }
  return found;
}

async function main() {
  const stale = await findStaleMarkers();
  const found = await findMockContent();
  if (stale.length > 0) {
    console.error(`Mock markers no longer match the source; update MARKERS:\n\n  ${stale.join('\n  ')}\n`);
  }
  if (found.length > 0) {
    console.error(`The production build contains mock data:\n\n  ${found.join('\n  ')}\n`);
    console.error(
      'Guard mock branches with `if (USE_MOCK_API)` and keep src/api/mocks free of module-level side effects.'
    );
  }
  if (stale.length > 0 || found.length > 0) process.exit(1);
  console.log('Production build has no mock data.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
