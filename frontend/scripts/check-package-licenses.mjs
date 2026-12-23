import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const REJECTED = new Set(['UNLICENSED', 'UNKNOWN']);

function declaredLicense(manifest) {
  const { license, licenses } = manifest;
  if (typeof license === 'string') return license.trim();
  if (license?.type) return String(license.type).trim();
  if (Array.isArray(licenses)) {
    return licenses
      .map((entry) => (typeof entry === 'string' ? entry : entry?.type))
      .filter(Boolean)
      .join(' OR ');
  }
  return '';
}

export async function checkPackageLicenses(packageDirs) {
  const checked = [];
  const rejected = [];

  for (const dir of packageDirs) {
    const manifest = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
    if (manifest.private) continue;

    const id = `${manifest.name}@${manifest.version}`;
    const license = declaredLicense(manifest);
    checked.push(id);
    if (!license || REJECTED.has(license.toUpperCase())) {
      rejected.push({ id, license: license || '(none)' });
    }
  }

  return { checked, rejected };
}

function productionPackageDirs() {
  const npmCli = process.env.npm_execpath;
  const [command, prefix] = npmCli ? [process.execPath, [npmCli]] : ['npm', []];
  const output = execFileSync(command, [...prefix, 'ls', '--omit=dev', '--all', '--parseable'], {
    encoding: 'utf8'
  });
  const root = resolve('.');
  return [...new Set(output.split('\n').map((line) => line.trim()))].filter(
    (dir) => dir && resolve(dir) !== root
  );
}

async function main() {
  const { checked, rejected } = await checkPackageLicenses(productionPackageDirs());

  if (rejected.length > 0) {
    console.error('Production dependencies without an acceptable license:\n');
    for (const { id, license } of rejected) {
      console.error(`  ${id}: ${license}`);
    }
    process.exit(1);
  }

  console.log(`Production dependency licenses OK (${checked.length} packages).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
