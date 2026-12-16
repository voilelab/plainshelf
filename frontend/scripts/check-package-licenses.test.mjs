import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { checkPackageLicenses } from './check-package-licenses.mjs';

let base = null;

async function check(manifests) {
  base = await mkdtemp(join(tmpdir(), 'licenses-'));
  const dirs = [];
  for (const [index, manifest] of manifests.entries()) {
    const dir = join(base, String(index));
    await mkdir(dir);
    await writeFile(join(dir, 'package.json'), JSON.stringify({ version: '1.0.0', ...manifest }));
    dirs.push(dir);
  }
  return checkPackageLicenses(dirs);
}

afterEach(async () => {
  if (base) await rm(base, { recursive: true, force: true });
  base = null;
});

describe('checkPackageLicenses', () => {
  it('accepts SPDX expressions and the legacy license shapes', async () => {
    const { checked, rejected } = await check([
      { name: 'a', license: 'MIT' },
      { name: 'b', license: '(MPL-2.0 OR Apache-2.0)' },
      { name: 'c', license: { type: 'ISC' } },
      { name: 'd', licenses: [{ type: 'MIT' }, 'Apache-2.0'] }
    ]);
    expect(rejected).toEqual([]);
    expect(checked).toEqual(['a@1.0.0', 'b@1.0.0', 'c@1.0.0', 'd@1.0.0']);
  });

  it('rejects missing, UNLICENSED and UNKNOWN licenses', async () => {
    const { rejected } = await check([
      { name: 'none' },
      { name: 'unlicensed', license: 'UNLICENSED' },
      { name: 'unknown', license: 'unknown' },
      { name: 'empty', licenses: [] }
    ]);
    expect(rejected.map(({ id }) => id)).toEqual([
      'none@1.0.0',
      'unlicensed@1.0.0',
      'unknown@1.0.0',
      'empty@1.0.0'
    ]);
  });

  it('skips private packages', async () => {
    const { checked, rejected } = await check([{ name: 'internal', private: true }]);
    expect(checked).toEqual([]);
    expect(rejected).toEqual([]);
  });
});
