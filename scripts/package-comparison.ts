import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { CatalogIndex } from '../src/types.ts';
import { catalogLoaderEntry, packageDataHash } from './package-data.ts';

export class PackageComparisonError extends Error {}

export type PackedFiles = Map<string, Buffer>;
const makeFile = /^makes\/[a-z\d][a-z\d-]*\.json$/;
const clientFile = /^client\/[a-z\d][a-z\d-]*\.(?:[cm]?js|d\.[cm]?ts)$/;
const metadataFiles = new Set(['package.json', 'data-manifest.json', 'README.md', 'LICENSE', 'ATTRIBUTION.md']);
const ignoredSettings = new Set([
  'version',
  'private',
  'files',
  'devDependencies',
  'publishConfig',
  'description',
  'license',
  'repository',
  'homepage',
  'bugs',
  'keywords',
  'author',
  'contributors',
  'funding',
]);
const digest = (content: Buffer | string) => createHash('sha256').update(content).digest('hex');

export function readPackedFiles(tarball: string): PackedFiles {
  const list = (flags: string) => execFileSync('tar', [flags, tarball], { encoding: 'utf8' }).trimEnd().split('\n');
  const entries = list('-tf');
  const details = list('-tvf');
  if (
    new Set(entries).size !== entries.length ||
    details.length !== entries.length ||
    details.some((line) => !line.startsWith('-')) ||
    entries.some((entry) => !/^package\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(entry))
  ) {
    throw new PackageComparisonError('Unsupported or duplicate entries in npm tarball.');
  }
  const dir = mkdtempSync(join(dirname(tarball), 'contents-'));
  try {
    execFileSync('tar', ['-xf', tarball, '-C', dir, '--no-same-owner', '--no-same-permissions', '-m']);
    return new Map(entries.map((entry) => [entry.slice('package/'.length), readFileSync(join(dir, entry))]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function file(files: PackedFiles, path: string) {
  const content = files.get(path);
  if (!content?.length) throw new PackageComparisonError(`Missing or empty packed file ${path}.`);
  return content;
}

export function packedFingerprint(files: PackedFiles) {
  return digest(JSON.stringify([...files].map(([path, content]) => [path, digest(content)] as const).sort(([a], [b]) => (a < b ? -1 : 1))));
}

// Resolve conditional exports and imports in the order written in package.json.
function orderedSettings(value: unknown, preserveOrder = false): unknown {
  if (Array.isArray(value)) return value.map((child) => orderedSettings(child, preserveOrder));
  if (!value || typeof value !== 'object') return value;
  const keys = Object.keys(value);
  if (!preserveOrder) keys.sort();
  const record = value as Record<string, unknown>;
  return Object.fromEntries(keys.map((key) => [key, orderedSettings(record[key], preserveOrder || key === 'exports' || key === 'imports')]));
}

function loaderWithoutInventory(content: Buffer, paths: string[]) {
  const inventory = ['index.json', ...paths].map(catalogLoaderEntry).join('\n');
  const text = content.toString('utf8');
  const block = `const loaders = new Map([\n${inventory}\n]);`;
  return text.replace(block, 'const loaders = new Map([\n]);');
}

function comparisonFiles(files: PackedFiles, expectedDataHash: string) {
  for (const path of metadataFiles) file(files, path);
  const pkg: Record<string, unknown> = JSON.parse(file(files, 'package.json').toString('utf8'));
  const manifest = JSON.parse(file(files, 'data-manifest.json').toString('utf8'));
  const index: CatalogIndex = JSON.parse(file(files, 'data/index.json').toString('utf8'));
  const archive: unknown = manifest.archiveSha256;
  if (typeof archive !== 'string' || !/^[a-f0-9]{64}$/.test(archive) || !Array.isArray(index.makes) || !index.makes.length) {
    throw new PackageComparisonError('Packed data manifest or catalog index is incomplete.');
  }
  const paths = index.makes.map((make) => make?.file);
  if (new Set(paths).size !== paths.length || paths.some((path) => typeof path !== 'string' || !makeFile.test(path))) {
    throw new PackageComparisonError('Invalid make-file inventory in the packed index.');
  }
  const hasSelector = files.has('data/selector.json');
  const dataPaths = hasSelector ? ['selector.json', ...paths] : paths;
  const data = new Map([
    ['data/index.json', digest(JSON.stringify({ makes: index.makes }))],
    ...dataPaths.map((path): [string, string] => [`data/${path}`, digest(file(files, `data/${path}`))]),
  ]);
  if (
    manifest.dataHash !== expectedDataHash ||
    packageDataHash(archive, index, (path) => file(files, `data/${path}`), hasSelector) !== expectedDataHash
  ) {
    throw new PackageComparisonError('Packed catalog data does not match its data hash.');
  }

  const settings = Object.fromEntries(Object.entries(pkg).filter(([key]) => !ignoredSettings.has(key)));
  file(files, 'client/index.js');
  file(files, 'client/index.d.ts');
  const code = new Map([['package.json', digest(JSON.stringify(orderedSettings(settings)))]]);
  for (const [path, content] of files) {
    if (metadataFiles.has(path) || data.has(path)) continue;
    if (!clientFile.test(path)) throw new PackageComparisonError(`Unrecognized packed file ${path}. Review the package contents before releasing.`);
    code.set(path, digest(path === 'client/catalog-loader.js' ? loaderWithoutInventory(content, paths) : content));
  }
  return { code, data, archive };
}

export function comparePackages(baseline: PackedFiles, staged: PackedFiles, lastDataHash: string, dataHash: string) {
  file(staged, 'data/selector.json');
  const before = comparisonFiles(baseline, lastDataHash);
  const after = comparisonFiles(staged, dataHash);
  const code = changedFiles(before.code, after.code);
  const data = changedFiles(before.data, after.data);
  const loader = 'client/catalog-loader.js';
  const oldLoader = baseline.get(loader);
  const newLoader = staged.get(loader);
  if (oldLoader && newLoader && !oldLoader.equals(newLoader) && !code.some(({ path }) => path === loader)) {
    data.push({ path: loader, change: 'changed' });
    data.sort((a, b) => (a.path < b.path ? -1 : 1));
  }
  return { code, data, snapshotChanged: before.archive !== after.archive, dataChanged: lastDataHash !== dataHash };
}

function changedFiles(before: Map<string, string>, after: Map<string, string>) {
  return [...new Set([...before.keys(), ...after.keys()])].sort().flatMap((path) => {
    if (before.get(path) === after.get(path)) return [];
    return [{ path, change: !before.has(path) ? 'added' : !after.has(path) ? 'removed' : 'changed' }];
  });
}
