import assert from 'node:assert/strict';
import test from 'node:test';
import { comparePackages } from '../scripts/package-comparison.ts';
import { packageDataHash } from '../scripts/package-data.ts';
import { planRelease } from '../scripts/release.ts';
import { packedFixture } from './fixtures/packed-package.ts';

const last = { version: '0.6.0', sourceCommit: 'a'.repeat(40), dataHash: '' };
const next = { version: '0.0.0', sourceCommit: 'b'.repeat(40), dataHash: '' };
const original = packedFixture(last);

type Fixture = ReturnType<typeof packedFixture>;
const asBuffers = (files: Fixture['files']) => new Map(Object.entries(files).map(([path, value]) => [path, Buffer.from(value)]));
const compare = (staged: Fixture, baseline = original) =>
  comparePackages(asBuffers(baseline.files), asBuffers(staged.files), baseline.dataHash, staged.dataHash);

test('repacking ignores version, staging flags, documentation and volatile data metadata', () => {
  const staged = packedFixture(next, { timestamp: '2026-10-12' });
  assert.deepEqual(compare(staged), { code: [], data: [], snapshotChanged: false, dataChanged: false });
});

test('implementation and declaration-only changes are listed separately by path', () => {
  const staged = packedFixture(next, { code: 'export const lookup = 2;' });
  assert.deepEqual(compare(staged).code, [{ path: 'client/index.js', change: 'changed' }]);
  staged.files['client/index.js'] = original.files['client/index.js'];
  staged.files['client/index.d.ts'] = 'export declare const lookup: string;';
  assert.deepEqual(compare(staged).code, [{ path: 'client/index.d.ts', change: 'changed' }]);
});

test('export additions, removal and conditional order affect runtime settings', () => {
  const staged = packedFixture(next);
  const pkg = JSON.parse(staged.files['package.json']);
  for (const exports of [
    { ...pkg.exports, './search': './client/index.js' },
    {},
    { '.': { import: './client/index.js', types: './client/index.d.ts' } },
  ]) {
    staged.files['package.json'] = JSON.stringify({ ...pkg, exports });
    assert.deepEqual(compare(staged).code, [{ path: 'package.json', change: 'changed' }]);
  }
  staged.files['package.json'] = JSON.stringify({ ...pkg, type: 'commonjs', dependencies: { example: '^1.0.0' }, engines: { node: '>=26' } });
  assert.deepEqual(compare(staged).code, [{ path: 'package.json', change: 'changed' }]);
});

test('data files and inventory-generated loader changes are recorded as data', () => {
  const selector = packedFixture(next, { selector: '[]' });
  assert.deepEqual(compare(selector).data, [{ path: 'data/selector.json', change: 'changed' }]);
  const stage = packedFixture(next, { make: 'Volvo' });
  const result = compare(stage);
  assert.deepEqual(result.code, []);
  assert.deepEqual(result.data, [
    { path: 'client/catalog-loader.js', change: 'changed' },
    { path: 'data/index.json', change: 'changed' },
    { path: 'data/makes/toyota.json', change: 'removed' },
    { path: 'data/makes/volvo.json', change: 'added' },
    { path: 'data/selector.json', change: 'changed' },
  ]);
  stage.files['client/catalog-loader.js'] += '\n// New loader behavior.';
  assert.deepEqual(compare(stage).code, [{ path: 'client/catalog-loader.js', change: 'changed' }]);
});

test('a pre-selector baseline works with its historical v1 data hash', () => {
  const legacy = packedFixture(last);
  const manifest = JSON.parse(legacy.files['data-manifest.json']);
  delete legacy.files['data/selector.json'];
  const index = JSON.parse(legacy.files['data/index.json']);
  legacy.dataHash = packageDataHash(manifest.archiveSha256, index, (path) => Buffer.from(legacy.files['data/' + path]), false);
  legacy.files['data-manifest.json'] = JSON.stringify({ ...manifest, dataHash: legacy.dataHash });
  assert.deepEqual(compare(original, legacy).data, [{ path: 'data/selector.json', change: 'added' }]);
});

test('missing files and unexplained data changes fail closed', () => {
  const staged = packedFixture(next);
  delete staged.files['data/makes/toyota.json'];
  assert.throws(() => compare(staged), /Missing or empty packed file data\/makes\/toyota/);
  staged.files['data/makes/toyota.json'] = '{}';
  assert.throws(() => compare(staged), /does not match its data hash/);
  delete staged.files['data/selector.json'];
  assert.throws(() => compare(staged), /Missing or empty packed file data\/selector/);
});

const commit = (message: string, ...paths: string[]) => ({ message, paths });
function decide(staged: Fixture, commits: ReturnType<typeof commit>[], version = last.version) {
  return planRelease({ ...last, version, dataHash: original.dataHash }, { ...next, dataHash: staged.dataHash }, compare(staged), commits);
}

test('reverted changes and maintenance-only package changes wait for an eligible bump', () => {
  const featureAndRevert = [commit('feat: add lookup', 'src/index.ts'), commit('revert: restore lookup', 'src/index.ts')];
  assert.equal(decide(packedFixture(next), featureAndRevert).nextVersion, null);

  const changed = packedFixture(next, { code: 'export const lookup = 2;' });
  const maintenance = [commit('refactor: compile entry point', 'src/index.ts')];
  const pending = decide(changed, maintenance);
  assert.equal(pending.nextVersion, null);
  assert.match(pending.reason, /no classified bump/);

  const changedWithSnapshot = packedFixture(next, { code: 'export const lookup = 2;', archive: 'c'.repeat(64) });
  const dataRelease = decide(changedWithSnapshot, [...maintenance, commit('feat: update demos', 'demo/index.html')]);
  assert.equal(dataRelease.nextVersion, '0.6.1');
  assert.equal(dataRelease.catalogOnly, true);
  assert.deepEqual(decide(changedWithSnapshot, [commit('fix: correct lookup', 'src/index.ts')]).applicableCommits, ['fix: correct lookup']);
});

test('the highest applicable package or deliberate data-breaking change wins in a mixed batch', () => {
  const changed = packedFixture(next, { code: 'export const lookup = 2;', make: 'Volvo' });
  const nonBreaking = [commit('feat: update a mapping', 'data/model-overrides.csv'), commit('fix: correct lookup', 'src/index.ts')];
  assert.equal(decide(changed, nonBreaking).nextVersion, '0.6.1');
  const breaking = [...nonBreaking, commit('data!: rename a published choice', 'data/model-overrides.csv')];
  assert.equal(decide(changed, breaking).nextVersion, '0.7.0');
  assert.equal(decide(changed, breaking, '1.0.0').nextVersion, '2.0.0');
  assert.equal(decide(changed, [...nonBreaking, commit('feat: add lookup', 'src/index.ts')]).nextVersion, '0.7.0');
});
