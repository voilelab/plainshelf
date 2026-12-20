import { buildShelfApiPath, fetchJson, isMockApiMode } from './client';
import { delay } from './mocks/latency';

export interface IgnoredDir {
  name: string;
  reason: string;
}

export interface IgnoredDirsState {
  fromShelfConfig: boolean;
  dirs: IgnoredDir[];
  defaults: IgnoredDir[];
  version: string;
  readOnly: boolean;
}

export const SHELF_CONFIG_CONFLICT = 'SHELF_CONFIG_CONFLICT';

const MOCK_DEFAULTS: IgnoredDir[] = [
  { name: '@eaDir', reason: 'Synology index and thumbnail sidecar' },
  { name: '#recycle', reason: 'Synology network recycle bin' },
  { name: '$RECYCLE.BIN', reason: 'Windows recycle bin, visible over SMB' },
  { name: 'lost+found', reason: 'ext filesystem recovery directory' }
];

let mockOwnList: IgnoredDir[] | null = null;
let mockVersion = 0;

function mockState(): IgnoredDirsState {
  return {
    fromShelfConfig: mockOwnList !== null,
    dirs: (mockOwnList ?? MOCK_DEFAULTS).map((dir) => ({ ...dir })),
    defaults: MOCK_DEFAULTS.map((dir) => ({ ...dir })),
    version: mockVersion === 0 ? '' : `mock-${mockVersion}`,
    readOnly: false
  };
}

function toDirs(value: unknown): IgnoredDir[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((entry): IgnoredDir[] =>
    entry && typeof entry.name === 'string'
      ? [{ name: entry.name, reason: typeof entry.reason === 'string' ? entry.reason : '' }]
      : []
  );
}

function toState(raw: unknown): IgnoredDirsState {
  const body = (raw ?? {}) as Record<string, unknown>;
  return {
    fromShelfConfig: body.source === 'shelf_json',
    dirs: toDirs(body.ignored_dirs),
    defaults: toDirs(body.defaults),
    version: typeof body.version === 'string' ? body.version : '',
    readOnly: body.read_only === true
  };
}

export async function getIgnoredDirs(shelfID?: string): Promise<IgnoredDirsState> {
  if (isMockApiMode()) {
    return delay(mockState());
  }
  return toState(await fetchJson<unknown>(buildShelfApiPath('/ignored-dirs', shelfID)));
}

async function putIgnoredDirs(
  ignored_dirs: IgnoredDir[] | null,
  version: string,
  shelfID?: string
): Promise<IgnoredDirsState> {
  if (isMockApiMode()) {
    mockOwnList = ignored_dirs ? ignored_dirs.map((dir) => ({ ...dir })) : null;
    mockVersion += 1;
    return delay(mockState());
  }
  return toState(
    await fetchJson<unknown>(buildShelfApiPath('/ignored-dirs', shelfID), {
      method: 'PUT',
      body: JSON.stringify({ ignored_dirs, version })
    })
  );
}

export function saveIgnoredDirs(dirs: IgnoredDir[], version: string, shelfID?: string): Promise<IgnoredDirsState> {
  return putIgnoredDirs(dirs, version, shelfID);
}

export function resetIgnoredDirs(version: string, shelfID?: string): Promise<IgnoredDirsState> {
  return putIgnoredDirs(null, version, shelfID);
}
