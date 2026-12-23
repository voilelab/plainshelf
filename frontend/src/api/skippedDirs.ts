import { buildShelfApiPath, fetchJson, isMockApiMode } from './client';
import { delay } from './mocks/latency';

type SkipRule = 'hidden' | 'default' | 'shelf_json';

export interface SkippedDir {
  folder: string[];
  rule: SkipRule;
  reason: string;
  books: number | null;
}

export interface SkippedDirsReport {
  available: boolean;
  scannedAt: number;
  dirs: SkippedDir[];
}

const MOCK_REPORT: SkippedDirsReport = {
  available: true,
  scannedAt: 0,
  dirs: [
    { folder: ['@eaDir'], rule: 'default', reason: 'Synology index and thumbnail sidecar', books: 0 },
    { folder: ['Fiction', '#recycle'], rule: 'default', reason: 'Synology network recycle bin', books: 2 }
  ]
};

function toRule(value: unknown): SkipRule {
  return value === 'hidden' || value === 'shelf_json' ? value : 'default';
}

function toReport(raw: unknown): SkippedDirsReport {
  const body = (raw ?? {}) as Record<string, unknown>;
  const dirs = Array.isArray(body.skipped_dirs) ? body.skipped_dirs : [];
  return {
    available: body.available === true,
    scannedAt: typeof body.scanned_at === 'number' ? body.scanned_at : 0,
    dirs: dirs.flatMap((dir): SkippedDir[] =>
      dir && Array.isArray(dir.folder) && dir.folder.every((part: unknown) => typeof part === 'string')
        ? [{
            folder: dir.folder,
            rule: toRule(dir.rule),
            reason: typeof dir.reason === 'string' ? dir.reason : '',
            books: typeof dir.books === 'number' ? dir.books : null
          }]
        : []
    )
  };
}

export async function getSkippedDirs(shelfID?: string): Promise<SkippedDirsReport> {
  if (isMockApiMode()) {
    return delay(structuredClone(MOCK_REPORT));
  }
  return toReport(await fetchJson<unknown>(buildShelfApiPath('/skipped-dirs', shelfID), undefined, { timeoutMs: 120_000 }));
}
