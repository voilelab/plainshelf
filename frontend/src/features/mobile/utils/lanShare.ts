import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface LanShareStatus {
  running: boolean;
  url: string;
  token: string;
  qr_code: string;
  error: string;
  shelf_ids: string[];
  endedReason: string;
  idleLimitMinutes: number;
}

export interface NearbyLanShare {
  name: string;
  host: string;
  port: number;
  path: string;
}

interface NearbyLanShares {
  shares: NearbyLanShare[];
  failed: boolean;
}

interface LanSharePlugin {
  getStatus(): Promise<LanShareStatus>;
  start(options: { shelfIds: string[] }): Promise<LanShareStatus>;
  rotateToken(): Promise<LanShareStatus>;
  stop(): Promise<LanShareStatus>;
  startDiscovery(): Promise<void>;
  stopDiscovery(): Promise<void>;
  addListener(event: 'lanShareChanged', listener: (status: LanShareStatus) => void): Promise<PluginListenerHandle>;
  addListener(event: 'lanSharesFound', listener: (found: NearbyLanShares) => void): Promise<PluginListenerHandle>;
}

export const LanShare = registerPlugin<LanSharePlugin>('PlainShelfLanShare');
