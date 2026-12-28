import { ApiError } from '@/api/client';
import { isMissingResponseError } from '@/providers/serverUnreachableError';

export function normalizeServerUrl(raw: string): string {
  const url = raw.trim();
  return !url || url.includes('://') ? url : `http://${url}`;
}

export function isServerUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) && URL.canParse(url);
}

export function serverSetupErrorKey(err: unknown): string {
  if (!(err instanceof ApiError) || isMissingResponseError(err)) {
    return 'mobileShelfForm.serverUnreachable';
  }
  if (err.status === 401) {
    return 'mobileShelfForm.serverUnauthorized';
  }
  if (err.status === 421) {
    return 'mobileShelfForm.serverHostRefused';
  }
  if (err.status !== undefined && err.status >= 500) {
    return 'mobileShelfForm.serverFailed';
  }
  return 'mobileShelfForm.serverNotPlainShelf';
}
