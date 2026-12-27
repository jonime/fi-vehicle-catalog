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
  'client/client.js',
  'client/client.d.ts',
  'client/catalog-loader.js',
  'client/search.js',
  'client/search.d.ts',
  'client/search-entry.js',
  'client/search-entry.d.ts',
  'client/selector-loader.js',
  'client/types.d.ts',
  'data/index.json',
  'data/selector.json',
  ...index.makes.map(({ file }) => `data/${file}`),
].sort();

try {
  const [packed] = JSON.parse(execFileSync(npm, ['pack', stage, '--json', '--ignore-scripts'], { cwd: consumer, encoding: 'utf8' })) as {
    filename: string;
    size: number;
    unpackedSize: number;
    files: { path: string }[];
  }[];
  assert.ok(packed, 'npm pack returned no tarball.');
  assert.deepEqual(packed.files.map(({ path }) => path).sort(), expected);
  console.log(`Tarball ${packed.size} bytes packed, ${packed.unpackedSize} bytes unpacked (${packed.files.length} files)`);
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  execFileSync(npm, ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', `./${packed.filename}`], {
    cwd: consumer,
    stdio: 'inherit',
  });
  assert.deepEqual(readFileSync(join(consumer, 'node_modules', name, 'data/selector.json')), readFileSync(join(stage, 'data/selector.json')));
  const readme = readFileSync(join(consumer, 'node_modules', name, 'README.md'), 'utf8');
  assert.ok(readme.includes(`npm install ${name}@${version}`));
  assert.ok(readme.includes('createCatalogClient()'));
  assert.doesNotMatch(readme, /\{\{(?:name|version|sourceCommit)\}\}/);
  const consumerSource = `
import assert from 'node:assert/strict';
import { createCatalogClient, type CatalogClientOptions, type FamilyEntry, type YearEntry } from ${JSON.stringify(name)};
import { createVehicleSearch, type VehicleSearchOptions, type VehicleSearchResult } from ${JSON.stringify(name + '/search')};
import selector from ${JSON.stringify(name + '/data/selector.json')} with { type: 'json' };
const make: string = ${JSON.stringify(index.makes[0]?.name)};
const expectedModels = ${JSON.stringify(index.makes[0]?.models)};
const client = createCatalogClient();
assert.ok((await client.makes()).includes(make));
const familyClient = createCatalogClient({ selection: 'family' });
assert.deepEqual(selector.map(({ name }) => name), await client.makes());
for (const entry of selector) {
  const models = await client.models(entry.name);
  const families = await familyClient.models(entry.name);
  const sameChoices = models.length === families.length && models.every((model, i) => model === families[i]);
  assert.deepEqual(entry, sameChoices ? { name: entry.name, models } : { name: entry.name, models, families });
}
const models = await client.models(make);
assert.equal(models.length, expectedModels);
const [entry]: YearEntry[] = await client.years(make, models[0]);
assert.ok(entry.vehicles > 0);
const options: CatalogClientOptions = { selection: 'hybrid' };
const hybrid = createCatalogClient(options);
const hybridMake = (await hybrid.makes()).includes('BMW') ? 'BMW' : make;
const choices = await hybrid.models(hybridMake);
assert.deepEqual(choices, await hybrid.families(hybridMake));
assert.ok(choices.length > 0);
const families: FamilyEntry[] = (await hybrid.make(hybridMake))?.families ?? [];
if (hybridMake === 'BMW') assert.ok(families.some(({ name }) => name === '3 Series'));
const familyName = families[0]?.name ?? choices[0];
const [year] = await hybrid.years(hybridMake, familyName);
const [variant] = await hybrid.variants(hybridMake, familyName, year.year);
assert.ok((await hybrid.variant(hybridMake, variant, year.year))?.vehicles);

for (const options of [{ selection: 'model' }, { selection: 'family' }, { selection: 'hybrid' }] satisfies VehicleSearchOptions[]) {
  const catalog = createCatalogClient(options);
  const search = createVehicleSearch({ ...options, limit: Number.MAX_SAFE_INTEGER });
  const selectable = new Map<string, Set<string>>();
  for (const { name } of selector) selectable.set(name, new Set(await catalog.models(name)));
  const checked = new Set<string>();
  const queries = new Set([...selectable].flatMap(([make, models]) => [...models].map((model) => make + ' ' + model)));
  for (const query of queries) {
    for (const { make, model } of search(query)) {
      assert.ok(selectable.get(make)?.has(model), make + ' ' + model + ' is selectable in ' + options.selection + ' mode');
      checked.add(JSON.stringify([make, model]));
    }
  }
  assert.equal(checked.size, [...selectable.values()].reduce((total, models) => total + models.size, 0));
}

for (const [query, make, model] of [['skoda oct', 'Škoda', 'Octavia'], ['vw golf', 'Volkswagen', 'Golf'], ['toyota chr', 'Toyota', 'C-HR']]) {
  const matches: VehicleSearchResult[] = createVehicleSearch()(query);
  const choice = matches.find((entry) => entry.make === make && entry.model === model);
  assert.ok(choice, query);
  assert.ok((await client.years(choice.make, choice.model)).length);
}
const [grouped] = createVehicleSearch({ selection: 'hybrid', limit: 5 })('bmw 3 ser');
assert.deepEqual(grouped, { make: 'BMW', model: '3 Series' });
assert.ok((await hybrid.years(grouped.make, grouped.model)).length);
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
