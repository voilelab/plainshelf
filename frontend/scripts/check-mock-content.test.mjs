import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { findMockContent, findStaleMarkers } from './check-mock-content.mjs';

let base;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'mock-content-'));
  await mkdir(join(base, 'assets'));
});

afterEach(() => rm(base, { recursive: true, force: true }));

describe('findMockContent', () => {
  it('names the chunk that carries a mock title', async () => {
    await writeFile(join(base, 'assets/clean.js'), 'const a="PlainShelf";');
    await writeFile(join(base, 'assets/bootstrap.js'), 'const b=[{title:`The Quiet River`}];');

    expect(await findMockContent(base)).toEqual([
      `${join('assets', 'bootstrap.js')} contains "The Quiet River"`
    ]);
  });

  it('accepts a build with no mock data', async () => {
    await writeFile(join(base, 'assets/clean.js'), 'const a="PlainShelf";');

    expect(await findMockContent(base)).toEqual([]);
  });

  it('refuses a directory with no scripts', async () => {
    await expect(findMockContent(base)).rejects.toThrow('No JavaScript found');
  });
});

describe('findStaleMarkers', () => {
  it('finds every marker in the current source', async () => {
    expect(await findStaleMarkers()).toEqual([]);
  });

  it('reports a marker its source no longer contains', async () => {
    const markers = [{ text: 'gone', source: 'assets/mock.ts' }];
    await writeFile(join(base, 'assets/mock.ts'), "'renamed'");

    expect(await findStaleMarkers(base, markers)).toEqual(['"gone" is not in assets/mock.ts']);
  });
});
