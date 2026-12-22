import { createHash } from 'node:crypto';
import type { CatalogIndex } from '../src/types.ts';

const digest = (content: string | Buffer) => createHash('sha256').update(content).digest('hex');

export function packageDataHash(archiveSha256: string, index: CatalogIndex, readFile: (file: string) => Buffer) {
  const files = ['selector.json', ...index.makes.map(({ file }) => file)].sort();
  const fileDigests = [['index.json', digest(JSON.stringify({ makes: index.makes }))], ...files.map((file) => [file, digest(readFile(file))])];
  return `v1:${digest(JSON.stringify([archiveSha256, fileDigests]))}`;
}
