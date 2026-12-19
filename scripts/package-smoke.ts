import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CatalogIndex } from '../src/types.ts';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const stage = resolve('dist-pkg');
const { name, version } = JSON.parse(readFileSync(join(stage, 'package.json'), 'utf8')) as { name: string; version: string };
const index: CatalogIndex = JSON.parse(readFileSync(join(stage, 'data/index.json'), 'utf8'));
const consumer = mkdtempSync(join(resolve('.cache'), 'package-smoke-'));
const tsc = resolve('node_modules/typescript/bin/tsc');
const expected = [
  'package.json',
  'README.md',
  'LICENSE',
  'ATTRIBUTION.md',
  'data-manifest.json',
  'client/index.js',
  'client/index.d.ts',
  'client/types.d.ts',
  'data/index.json',
  ...index.makes.map(({ file }) => `data/${file}`),
].sort();

try {
  const [packed] = JSON.parse(execFileSync(npm, ['pack', stage, '--json', '--ignore-scripts'], { cwd: consumer, encoding: 'utf8' })) as {
    filename: string;
    size: number;
    unpackedSize: number;
    files: { path: string }[];
  }[];
  assert.deepEqual(packed.files.map(({ path }) => path).sort(), expected);
  console.log(`Tarball ${packed.size} bytes packed, ${packed.unpackedSize} bytes unpacked (${packed.files.length} files)`);
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  execFileSync(npm, ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', `./${packed.filename}`], {
    cwd: consumer,
    stdio: 'inherit',
  });
  const readme = readFileSync(join(consumer, 'node_modules', name, 'README.md'), 'utf8');
  assert.ok(readme.includes(`npm install ${name}@${version}`));
  assert.ok(readme.includes(`https://cdn.jsdelivr.net/npm/${name}@${version}/data`));
  assert.doesNotMatch(readme, /\{\{(?:name|version|sourceCommit)\}\}/);
  const consumerSource = `
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCatalogClient, type YearEntry } from ${JSON.stringify(name)};
const make: string = ${JSON.stringify(index.makes[0]?.name)};
const expectedModels = ${JSON.stringify(index.makes[0]?.models)};
const indexUrl = import.meta.resolve(${JSON.stringify(`${name}/data/index.json`)});
const client = createCatalogClient({
  baseUrl: new URL('.', indexUrl).href,
  fetchJson: async (url) => JSON.parse(await readFile(new URL(url), 'utf8')),
});
const models = await client.models(make);
assert.equal(models.length, expectedModels);
const [entry]: YearEntry[] = await client.years(make, models[0]);
assert.ok(entry.vehicles > 0);
`;
  writeFileSync(join(consumer, 'smoke.ts'), consumerSource);
  // Use the repository toolchain for checks but resolve the client from the isolated install.
  const nodeTypes = resolve('node_modules/@types');
  writeFileSync(
    join(consumer, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: { noEmit: true, strict: true, module: 'nodenext', typeRoots: [nodeTypes], types: ['node'] },
      files: ['smoke.ts'],
    }),
  );
  execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], { cwd: consumer, stdio: 'inherit' });
  execFileSync(process.execPath, ['smoke.ts'], { cwd: consumer, stdio: 'inherit' });
  const archiveOutput = process.env.PACKAGE_TARBALL_DIR;
  if (archiveOutput) {
    const destination = resolve(archiveOutput, packed.filename);
    copyFileSync(join(consumer, packed.filename), destination);
    console.log(`Verified tarball: ${destination}`);
  }
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
