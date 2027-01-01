import { fetchJson, USE_MOCK_API } from './client';

interface VersionResponse {
  version?: unknown;
}

export async function getServerVersion(): Promise<string> {
  if (USE_MOCK_API) {
    return 'dev';
  }

  const res = await fetchJson<VersionResponse>('/api/version');
  return typeof res?.version === 'string' ? res.version : '';
}
