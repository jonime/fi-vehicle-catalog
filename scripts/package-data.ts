import { createHash } from 'node:crypto';
import type { CatalogIndex } from '../src/types.ts';

const digest = (content: string | Buffer) => createHash('sha256').update(content).digest('hex');

export function packageDataHash(archiveSha256: string, index: CatalogIndex, readFile: (file: string) => Buffer, includeSelector = true) {
  const files = index.makes.map(({ file }) => file);
  if (includeSelector) files.push('selector.json');
  files.sort();
  const fileDigests = [['index.json', digest(JSON.stringify({ makes: index.makes }))], ...files.map((file) => [file, digest(readFile(file))])];
  return `v1:${digest(JSON.stringify([archiveSha256, fileDigests]))}`;
}

export function catalogLoaderEntry(path: string) {
  return `  [${JSON.stringify(path)}, () => import(${JSON.stringify(`../data/${path}`)}, { with: { type: 'json' } })],`;
}
