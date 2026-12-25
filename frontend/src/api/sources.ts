import {
  buildApiUrl,
  buildShelfApiPath,
  fetchBlob,
  fetchFile,
  fetchJson,
  fetchText,
  isMockApiMode,
  isReadableWithoutToken
} from './client';
import { isPageDirection, isSourceFormat } from '@/types/source';
import type { CreateSourceOptions, DeriveSourceOptions, DownloadedFile, PageDirection, SourceMeta, SourcePageList } from '@/types/source';

interface SourceStoreItem {
  meta: SourceMeta;
  content: string;
}

const mockSource: Record<string, SourceStoreItem[]> = {};
const SOURCE_UPLOAD_TIMEOUT_MS = 300_000;

function countLines(value: string): number {
  return value.length === 0 ? 0 : value.split(/\r\n|\r|\n/).length;
}

function buildSourceMeta(id: string, createdAt: string, content: string, format: 'txt' | 'md' = 'txt'): SourceMeta {
  return {
    schema_version: 1,
    id,
    created_at: createdAt,
    comment: 'Mock source',
    md5_hash: hashText(content),
    format,
    line_count: countLines(content),
    char_count: content.length
  };
}

function normalizeSourceMeta(raw: unknown): SourceMeta {
  const record = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const meta: SourceMeta = {
    id: typeof record.id === 'string' ? record.id : '',
    created_at: typeof record.created_at === 'string' ? record.created_at : '',
    comment: typeof record.comment === 'string' ? record.comment : '',
    md5_hash: typeof record.md5_hash === 'string' ? record.md5_hash : ''
  };

  if (typeof record.schema_version === 'number' && Number.isFinite(record.schema_version)) {
    meta.schema_version = Math.trunc(record.schema_version);
  }

  if (isSourceFormat(record.format)) {
    meta.format = record.format;
  }

  if (isPageDirection(record.page_direction)) {
    meta.page_direction = record.page_direction;
  }

  if (typeof record.line_count === 'number' && Number.isFinite(record.line_count)) {
    meta.line_count = Math.trunc(record.line_count);
  }

  if (typeof record.char_count === 'number' && Number.isFinite(record.char_count)) {
    meta.char_count = Math.trunc(record.char_count);
  }

  if (typeof record.size_bytes === 'number' && Number.isFinite(record.size_bytes) && record.size_bytes >= 0) {
    meta.size_bytes = Math.trunc(record.size_bytes);
  }

  return meta;
}

function hashText(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash +=
      (hash << 1) +
      (hash << 4) +
      (hash << 7) +
      (hash << 8) +
      (hash << 24);
  }

  return (hash >>> 0).toString(16).padStart(8, '0');
}

function ensureMockSource(bookId: string): SourceStoreItem[] {
  if (mockSource[bookId]) {
    return mockSource[bookId];
  }

  const now = new Date();
  const firstId = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-090000`;
  const secondId = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-120000`;
  const firstContent = `# Source ${firstId}\n\nBook ${bookId} sample content.`;
  const secondContent = `# Source ${secondId}\n\nSecond source for ${bookId}.`;

  mockSource[bookId] = [
    {
      meta: buildSourceMeta(secondId, now.toISOString(), secondContent),
      content: secondContent
    },
    {
      meta: buildSourceMeta(firstId, new Date(now.getTime() - 30 * 60 * 1000).toISOString(), firstContent),
      content: firstContent
    }
  ];

  return mockSource[bookId];
}

export async function listSource(bookId: string): Promise<SourceMeta[]> {
  if (isMockApiMode()) {
    return ensureMockSource(bookId).map((item) => ({ ...item.meta }));
  }

  const data = await fetchJson<unknown>(buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources`));
  if (Array.isArray(data)) {
    return data.map(normalizeSourceMeta);
  }

  return [];
}

export async function getSource(bookId: string, sourceId: string): Promise<SourceMeta> {
  if (isMockApiMode()) {
    const item = ensureMockSource(bookId).find((source) => source.meta.id === sourceId);
    if (!item) {
      throw new Error('Source not found');
    }
    return { ...item.meta };
  }

  const data = await fetchJson<unknown>(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}`)
  );
  return normalizeSourceMeta(data);
}

export async function getSourceContent(bookId: string, sourceId: string): Promise<string> {
  if (isMockApiMode()) {
    const item = ensureMockSource(bookId).find((source) => source.meta.id === sourceId);
    if (!item) {
      throw new Error('Source not found');
    }
    return item.content;
  }

  return await fetchText(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/content`)
  );
}

function sourceDownloadPath(bookId: string, sourceId: string): string {
  return buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/download`);
}

export async function downloadSource(bookId: string, sourceId: string): Promise<DownloadedFile> {
  if (isMockApiMode()) {
    const content = await getSourceContent(bookId, sourceId);
    return { blob: new Blob([content], { type: 'text/plain;charset=utf-8' }), name: `${bookId}.txt` };
  }

  const { blob, name } = await fetchFile(sourceDownloadPath(bookId, sourceId));
  return { blob, name: name ?? sourceId };
}

async function directLink(path: string): Promise<string | null> {
  if (isMockApiMode()) return null;
  return (await isReadableWithoutToken(path)) ? buildApiUrl(path) : null;
}

export function sourceDownloadLink(bookId: string, sourceId: string): Promise<string | null> {
  return directLink(sourceDownloadPath(bookId, sourceId));
}

function bookPackagePath(bookId: string): string {
  return buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/package.zip`);
}

export async function downloadBookPackage(bookId: string): Promise<DownloadedFile> {
  if (isMockApiMode()) {
    throw new Error('Book packages are not served in mock API mode');
  }

  const { blob, name } = await fetchFile(bookPackagePath(bookId));
  return { blob, name: name ?? `${bookId}.bookpkg.zip` };
}

export function bookPackageLink(bookId: string): Promise<string | null> {
  return directLink(bookPackagePath(bookId));
}

function sourceAssetPath(bookId: string, sourceId: string, name: string): string {
  return buildShelfApiPath(
    `/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/assets/${encodeURIComponent(name)}`
  );
}

export async function getSourceAsset(bookId: string, sourceId: string, name: string): Promise<Blob> {
  if (isMockApiMode()) {
    throw new Error('Source assets are not served in mock API mode');
  }

  return await fetchBlob(sourceAssetPath(bookId, sourceId, name));
}

export async function putSourceAsset(bookId: string, sourceId: string, name: string, image: Blob): Promise<void> {
  if (isMockApiMode()) {
    throw new Error('Source assets are not served in mock API mode');
  }

  await fetchJson<void>(sourceAssetPath(bookId, sourceId, name), {
    method: 'PUT',
    headers: { 'Content-Type': image.type || 'application/octet-stream' },
    body: image
  }, {
    timeoutMs: SOURCE_UPLOAD_TIMEOUT_MS
  });
}

export async function deleteSourceAsset(bookId: string, sourceId: string, name: string): Promise<void> {
  if (isMockApiMode()) {
    throw new Error('Source assets are not served in mock API mode');
  }

  await fetchJson<void>(sourceAssetPath(bookId, sourceId, name), { method: 'DELETE' });
}

export async function fetchExternalImage(
  bookId: string,
  sourceId: string,
  url: string,
  signal?: AbortSignal
): Promise<Blob> {
  if (isMockApiMode()) {
    throw new Error('External images are not fetched in mock API mode');
  }

  return await fetchBlob(
    buildShelfApiPath(
      `/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/external-images`
    ),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal
    }
  );
}

export async function getSourceAssetsBundle(
  bookId: string,
  sourceId: string,
  names: string[]
): Promise<Blob> {
  if (isMockApiMode()) {
    throw new Error('Source assets are not served in mock API mode');
  }

  const path = buildShelfApiPath(
    `/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/assets.zip`
  );
  const query = names.map((name) => `name=${encodeURIComponent(name)}`).join('&');
  return await fetchBlob(query ? `${path}?${query}` : path);
}

export async function createSource(bookId: string, options?: CreateSourceOptions): Promise<SourceMeta> {
  if (isMockApiMode()) {
    const sources = ensureMockSource(bookId);
    const now = new Date();
    const id = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}-${String(now.getMilliseconds()).padStart(3, '0')}-${Math.random().toString(36).slice(2, 7)}`;
    const content = options?.content ?? '';
    const format = options?.format ?? 'txt';
    const newItem: SourceStoreItem = {
      meta: {
        ...buildSourceMeta(id, now.toISOString(), content, format),
        comment: options?.comment ?? ''
      },
      content
    };
    sources.unshift(newItem);
    return { ...newItem.meta };
  }

  const body = options ? JSON.stringify({
    content: options.content ?? '',
    format: options.format ?? 'txt',
    comment: options.comment ?? '',
    set_current: options.setCurrent ?? false
  }) : undefined;
  const data = await fetchJson<unknown>(buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources`), {
    method: 'POST',
    ...(options ? { headers: { 'Content-Type': 'application/json' } } : {}),
    body
  }, {
    timeoutMs: SOURCE_UPLOAD_TIMEOUT_MS
  });
  return normalizeSourceMeta(data);
}

export async function deriveSource(
  bookId: string,
  sourceId: string,
  options: DeriveSourceOptions = {}
): Promise<SourceMeta> {
  if (isMockApiMode()) {
    throw new Error('Converting an original is not available in mock API mode');
  }

  const data = await fetchJson<unknown>(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/derive`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(options.strategy ? { strategy: options.strategy } : {}),
        set_current: options.setCurrent ?? false
      })
    },
    { timeoutMs: SOURCE_UPLOAD_TIMEOUT_MS }
  );
  return normalizeSourceMeta(data);
}

export async function deleteSource(bookId: string, sourceId: string): Promise<void> {
  if (isMockApiMode()) {
    const sources = ensureMockSource(bookId);
    const index = sources.findIndex((source) => source.meta.id === sourceId);
    if (index === -1) {
      throw new Error('Source not found');
    }
    sources.splice(index, 1);
    return;
  }

  await fetchJson<void>(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}`),
    { method: 'DELETE' }
  );
}

export async function deleteSourceComment(bookId: string, sourceId: string): Promise<void> {
  if (isMockApiMode()) {
    const item = ensureMockSource(bookId).find((source) => source.meta.id === sourceId);
    if (!item) {
      throw new Error('Source not found');
    }
    item.meta = { ...item.meta, comment: '' };
    return;
  }

  await fetchJson<void>(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/comment`),
    { method: 'DELETE' }
  );
}

export async function setCurrentSource(bookId: string, sourceId: string): Promise<void> {
  if (isMockApiMode()) {
    const sources = ensureMockSource(bookId);
    const found = sources.some((source) => source.meta.id === sourceId);
    if (!found) {
      throw new Error('Source not found');
    }
    return;
  }

  await fetchJson<void>(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/current`),
    { method: 'PUT' }
  );
}

export async function refreshSourceMeta(bookId: string, sourceId: string): Promise<SourceMeta> {
  if (isMockApiMode()) {
    const item = ensureMockSource(bookId).find((source) => source.meta.id === sourceId);
    if (!item) {
      throw new Error('Source not found');
    }
    item.meta = {
      ...buildSourceMeta(item.meta.id, item.meta.created_at, item.content, item.meta.format === 'md' ? 'md' : 'txt'),
      comment: item.meta.comment
    };
    return { ...item.meta };
  }

  const data = await fetchJson<unknown>(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/refresh`),
    { method: 'POST' }
  );
  return normalizeSourceMeta(data);
}

export async function updateSourceContent(bookId: string, sourceId: string, content: string): Promise<void> {
  if (isMockApiMode()) {
    const sources = ensureMockSource(bookId);
    const item = sources.find((source) => source.meta.id === sourceId);
    if (!item) {
      throw new Error('Source not found');
    }
    item.content = content;
    item.meta = {
      ...buildSourceMeta(item.meta.id, item.meta.created_at, content, item.meta.format === 'md' ? 'md' : 'txt'),
      comment: item.meta.comment
    };
    return;
  }

  await fetchText(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/content`),
    {
      method: 'PATCH',
      headers: {
        Accept: 'text/plain',
        'Content-Type': 'text/plain'
      },
      body: content
    }
  );
}

export async function getSourcePages(bookId: string, sourceId: string): Promise<SourcePageList> {
  return fetchJson<SourcePageList>(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/pages`)
  );
}

function sourcePagesPath(bookId: string, sourceId: string): string {
  return buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/pages`);
}

export async function replaceSourcePages(
  bookId: string,
  sourceId: string,
  md5Hash: string,
  names: string[]
): Promise<SourcePageList> {
  return fetchJson<SourcePageList>(sourcePagesPath(bookId, sourceId), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pages: names, md5_hash: md5Hash })
  });
}

export async function insertSourcePage(
  bookId: string,
  sourceId: string,
  md5Hash: string,
  position: number,
  image: Blob
): Promise<SourcePageList> {
  const query = new URLSearchParams({ md5_hash: md5Hash, position: String(position) });
  return fetchJson<SourcePageList>(`${sourcePagesPath(bookId, sourceId)}?${query.toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': image.type || 'application/octet-stream' },
    body: image
  }, {
    timeoutMs: SOURCE_UPLOAD_TIMEOUT_MS
  });
}

export async function deleteSourcePage(
  bookId: string,
  sourceId: string,
  md5Hash: string,
  name: string
): Promise<SourcePageList> {
  const query = new URLSearchParams({ md5_hash: md5Hash });
  return fetchJson<SourcePageList>(
    `${sourcePagesPath(bookId, sourceId)}/${encodeURIComponent(name)}?${query.toString()}`,
    { method: 'DELETE' }
  );
}

export async function setSourcePageDirection(
  bookId: string,
  sourceId: string,
  direction: PageDirection
): Promise<SourceMeta> {
  const data = await fetchJson<unknown>(
    buildShelfApiPath(`/books/${encodeURIComponent(bookId)}/sources/${encodeURIComponent(sourceId)}/page-direction`),
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_direction: direction })
    }
  );
  return normalizeSourceMeta(data);
}
