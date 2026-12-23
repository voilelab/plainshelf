import { fetchJson } from './client';

export interface ServerAccess {
  conf_path: string;
  listen_addr: string;
  loopback_only: boolean;
  security_mode: string;
  protect_read: boolean;
  allowed_origins: string[];
  lan_addresses: string[];
}

export function getServerAccess(): Promise<ServerAccess> {
  return fetchJson<ServerAccess>('/api/server-access');
}
