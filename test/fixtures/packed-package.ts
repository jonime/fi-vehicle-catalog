import { catalogLoaderEntry, packageDataHash } from '../../scripts/package-data.ts';
import type { ReleaseManifest } from '../../scripts/release.ts';
import type { CatalogIndex } from '../../src/types.ts';

export function packedFixture(
  manifest: ReleaseManifest,
  { archive = 'a'.repeat(64), make = 'Toyota', selector, code = 'export const lookup = 1;', timestamp = '2026-10-01' } = {} as {
    archive?: string;
    make?: string;
    selector?: string;
    code?: string;
    timestamp?: string;
  },
) {
  const path = `makes/${make.toLowerCase()}.json`;
  const index: CatalogIndex = {
    generatedAt: timestamp,
    source: { url: 'https://example.com/archive.zip', size: 1024, lastModified: '2026-09-30' },
    makes: [{ name: make, file: path, vehicles: 10, models: 1 }],
  };
  const assets: Record<string, string> = {
    'selector.json': selector ?? JSON.stringify([{ name: make, models: ['Example'] }]),
    [path]: JSON.stringify({ name: make }),
  };
  const dataHash = packageDataHash(archive, index, (path) => Buffer.from(assets[path]));
  return {
    dataHash,
    files: {
      'package.json': JSON.stringify({
        name: 'catalog-test',
        version: manifest.version,
        ...(manifest.version === '0.0.0' ? { private: true } : {}),
        type: 'module',
        exports: { '.': { types: './client/index.d.ts', import: './client/index.js' } },
      }),
      'data-manifest.json': JSON.stringify({ ...manifest, archiveSha256: archive, dataHash }),
      'data/index.json': JSON.stringify(index),
      ...Object.fromEntries(Object.entries(assets).map(([path, value]) => ['data/' + path, value])),
      'client/index.js': code,
      'client/index.d.ts': 'export declare const lookup: number;',
      'client/catalog-loader.js': `const loaders = new Map([\n${['index.json', path].map(catalogLoaderEntry).join('\n')}\n]);\nexport { loaders };\n`,
      'README.md': `Catalog ${manifest.version} at ${manifest.sourceCommit}`,
      LICENSE: 'MIT license',
      'ATTRIBUTION.md': 'Traficom',
    } as Record<string, string>,
  };
}
