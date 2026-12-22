import assert from 'node:assert/strict';
import test from 'node:test';
import { packageDataHash } from '../scripts/package-data.ts';
import type { CatalogIndex } from '../src/types.ts';

const source = { url: 'https://example.com/archive.zip', size: 1024, lastModified: '2026-09-30' };
const index: CatalogIndex = {
  generatedAt: '2026-10-01',
  source,
  makes: [{ name: 'Toyota', file: 'makes/toyota.json', models: 1, vehicles: 10 }],
};
const readFile = (file: string) => Buffer.from(file === 'selector.json' ? '[{"name":"Toyota","models":["Corolla"]}]' : '{"name":"Toyota"}');

test('package data digest ignores volatile metadata and detects changed input or catalog files', () => {
  const original = packageDataHash('archive-a', index, readFile);
  assert.match(original, /^v1:[a-f\d]{64}$/);
  assert.equal(packageDataHash('archive-a', { ...index, generatedAt: '2026-10-02', source: { ...source, size: 2048 } }, readFile), original);
  assert.notEqual(packageDataHash('archive-b', index, readFile), original);
  for (const changed of ['makes/toyota.json', 'selector.json']) {
    assert.notEqual(
      packageDataHash('archive-a', index, (file) => (file === changed ? Buffer.concat([readFile(file), Buffer.from(' ')]) : readFile(file))),
      original,
    );
  }
  assert.notEqual(packageDataHash('archive-a', { ...index, makes: [{ ...index.makes[0], vehicles: 11 }] }, readFile), original);
});
