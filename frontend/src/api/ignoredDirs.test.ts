import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchJsonMock } = vi.hoisted(() => ({
  fetchJsonMock: vi.fn()
}));

vi.mock('./client', async () => {
  const actual = await vi.importActual<typeof import('./client')>('./client');
  return {
    ApiError: actual.ApiError,
    fetchJson: fetchJsonMock,
    buildShelfApiPath: (path: string) => `/api/shelves/s1${path}`,
    isMockApiMode: () => false
  };
});

const { getIgnoredDirs, resetIgnoredDirs, saveIgnoredDirs } = await import('./ignoredDirs');

const RESPONSE = {
  source: 'shelf_json',
  ignored_dirs: [{ name: '@Snapshot', reason: 'snapshots' }, { name: 'Thumbs' }],
  defaults: [{ name: '@eaDir', reason: 'Synology' }],
  version: 'v1',
  read_only: false
};

beforeEach(() => {
  fetchJsonMock.mockReset();
});

describe('getIgnoredDirs', () => {
  it('reads the list, its source and the defaults', async () => {
    fetchJsonMock.mockResolvedValueOnce(RESPONSE);

    await expect(getIgnoredDirs()).resolves.toEqual({
      fromShelfConfig: true,
      dirs: [{ name: '@Snapshot', reason: 'snapshots' }, { name: 'Thumbs', reason: '' }],
      defaults: [{ name: '@eaDir', reason: 'Synology' }],
      version: 'v1',
      readOnly: false
    });
    expect(fetchJsonMock).toHaveBeenCalledWith('/api/shelves/s1/ignored-dirs');
  });
});

describe('saveIgnoredDirs', () => {
  it('puts the list with the version it was read at', async () => {
    fetchJsonMock.mockResolvedValueOnce(RESPONSE);

    await saveIgnoredDirs([{ name: '@Snapshot', reason: 'snapshots' }], 'v0');

    const [path, init] = fetchJsonMock.mock.calls[0];
    expect(path).toBe('/api/shelves/s1/ignored-dirs');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({
      ignored_dirs: [{ name: '@Snapshot', reason: 'snapshots' }],
      version: 'v0'
    });
  });
});

describe('resetIgnoredDirs', () => {
  it('removes the field rather than writing the default names', async () => {
    fetchJsonMock.mockResolvedValueOnce({ ...RESPONSE, source: 'default' });

    const state = await resetIgnoredDirs('v1');

    const body = JSON.parse(fetchJsonMock.mock.calls[0][1].body);
    expect(body).toEqual({ ignored_dirs: null, version: 'v1' });
    expect(state.fromShelfConfig).toBe(false);
  });
});
