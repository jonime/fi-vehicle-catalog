import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { archive, metadata, marker, fingerprint, upToDate } from '../scripts/build-info.ts';

test('reuse requires identical build inputs and complete outputs', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'src', 'data', '.cache', 'dist']) mkdirSync(join(root, dir));
  const files = [
    'scripts/build.ts',
    'scripts/build-info.ts',
    'src/catalog.ts',
    'src/mercedes.ts',
    'src/normalize.ts',
    'src/plausible.ts',
    'src/types.ts',
    'data/maps.csv',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    metadata,
    archive,
  ];
  const write = (file: string, value: string) => writeFileSync(join(root, file), value);
  for (const file of files) write(file, 'a');
  const hash = () => fingerprint(root, 1950, 10);
  const digest = await hash();
  assert.notEqual(await fingerprint(root, 1951, 10), digest);
  assert.notEqual(await fingerprint(root, 1950, 11), digest);
  for (const file of files) {
    write(file, 'b');
    assert.notEqual(await hash(), digest, file);
    write(file, 'a');
  }
  assert.equal(await hash(), digest);
  write(marker, JSON.stringify({ fingerprint: digest }));
  write('dist/catalog.json', '{}');
  assert.equal(upToDate(root, digest), false);
  write('dist/unmapped.csv', 'header');
  assert.equal(upToDate(root, digest), true);
  assert.equal(upToDate(root, 'different'), false);
  write(marker, '{');
  assert.equal(upToDate(root, digest), false);
});
