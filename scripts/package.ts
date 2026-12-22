import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { archive, fingerprint, upToDate } from './build-info.ts';
import { packageDataHash } from './package-data.ts';
import { packageReadme } from './package-readme.ts';
import { aggregateCatalog } from '../src/report.ts';
import type { Catalog, CatalogIndex } from '../src/types.ts';

const output = 'dist-pkg';
const version = process.env.PACKAGE_VERSION ?? '0.1.0';
const name = process.env.PACKAGE_NAME ?? 'fi-vehicle-catalog';
const repository = { type: 'git', url: 'git+https://github.com/jonime/fi-vehicle-catalog.git' };
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();

if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version)) throw new Error('PACKAGE_VERSION must be a stable semver version.');
if (!/^(?:@[a-z\d][a-z\d._-]*\/)?[a-z\d][a-z\d._-]*$/.test(name) || name.length > 214) throw new Error('Invalid PACKAGE_NAME.');
if (!upToDate('.', await fingerprint('.', Number(process.env.MIN_YEAR ?? 1950), Number(process.env.MIN_VEHICLES ?? 10)))) {
  throw new Error('Run npm run build with the same build settings before staging the package.');
}

const sourceCommit = git('rev-parse', 'HEAD');
if (git('status', '--porcelain', '--untracked-files=no')) throw new Error('Commit tracked changes before staging a package for this commit.');
const catalog: Catalog = JSON.parse(readFileSync('dist/catalog.json', 'utf8'));
const index: CatalogIndex = JSON.parse(readFileSync('dist/data/index.json', 'utf8'));
const archiveHash = createHash('sha256');
for await (const chunk of createReadStream(archive)) archiveHash.update(chunk);
const archiveSha256 = archiveHash.digest('hex');
const archiveEntries = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' });
const snapshot = archiveEntries.match(/(?:^|\n)tieliikenteen_avoindata_(\d\d)_(\d\d)_(\d{4})\.csv(?:\r?\n|$)/);
const snapshotDate = snapshot ? `${snapshot[3]}-${snapshot[2]}-${snapshot[1]}` : null;

const dataHash = packageDataHash(archiveSha256, index, (file) => readFileSync(`dist/data/${file}`));
const { makes, models, combinations, vehicles } = aggregateCatalog(catalog.makes).catalog;
const counts = { makes, models, combinations, vehicles };

const writeJson = (file: string, value: unknown) => writeFileSync(`${output}/${file}`, `${JSON.stringify(value, null, 2)}\n`);
cpSync('dist/data', `${output}/data`, { recursive: true });
const catalogFiles = ['index.json', ...index.makes.map(({ file }) => file)];
const imports = catalogFiles.map(
  (file) => `  [${JSON.stringify(file)}, () => import(${JSON.stringify(`../data/${file}`)}, { with: { type: 'json' } })],`,
);
writeFileSync(
  `${output}/client/catalog-loader.js`,
  `const loaders = new Map([
${imports.join('\n')}
]);

export async function loadCatalogJson(file) {
  const load = loaders.get(file);
  if (!load) throw new Error(\`Unknown catalog file: \${file}\`);
  return structuredClone((await load()).default);
}
`,
);
writeFileSync(
  `${output}/client/search-entry.js`,
  `import selector from '../data/selector.json' with { type: 'json' };
import { createVehicleSearch as createSearch } from './search.js';

export function createVehicleSearch(options) {
  return createSearch(selector, options);
}
`,
);
writeFileSync(
  `${output}/client/search-entry.d.ts`,
  `import type { VehicleSearchOptions, VehicleSearchResult } from './search.js';

export type { VehicleSearchOptions, VehicleSearchResult } from './search.js';
export declare function createVehicleSearch(options?: VehicleSearchOptions): (query: string) => VehicleSearchResult[];
`,
);
cpSync('LICENSE', `${output}/LICENSE`);
writeJson('package.json', {
  name,
  version,
  private: true,
  description: 'Finnish vehicle catalog built from Traficom open data',
  license: 'MIT',
  repository,
  type: 'module',
  types: './client/index.d.ts',
  exports: {
    '.': { types: './client/index.d.ts', import: './client/index.js' },
    './search': { types: './client/search-entry.d.ts', import: './client/search-entry.js' },
    './data/*': './data/*',
  },
  sideEffects: false,
  files: [
    'client/index.js',
    'client/client.js',
    'client/catalog-loader.js',
    'client/search.js',
    'client/search-entry.js',
    'client/*.d.ts',
    'data',
    'data-manifest.json',
    'ATTRIBUTION.md',
  ],
});
writeJson('data-manifest.json', { version, sourceCommit, archiveSha256, source: index.source, snapshotDate, counts, dataHash });
writeFileSync(
  `${output}/ATTRIBUTION.md`,
  `# Data attribution\n\nSource: Traficom, vehicle register open data ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The source data was modified by filtering, normalizing and aggregating register rows.\n\nRegister snapshot: ${snapshotDate ?? 'date unavailable'}.\n\nSource archive: ${index.source.url}\n`,
);
writeFileSync(`${output}/README.md`, packageReadme({ name, version, sourceCommit }));
console.log(`Staged ${name}@${version} with data hash ${dataHash}`);
