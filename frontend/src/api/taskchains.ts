import { fetchJson, USE_MOCK_API } from './client';
import type { TaskChain } from '@/types/task';
import { mockGetTaskChain } from './mocks/taskchains';

export async function getTaskChain(taskChainID: string): Promise<TaskChain> {
  if (USE_MOCK_API) {
    return mockGetTaskChain(taskChainID);
  }

  return await fetchJson<TaskChain>(`/api/taskchains/${encodeURIComponent(taskChainID)}`);
}
