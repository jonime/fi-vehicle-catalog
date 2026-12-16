import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogTotals, checkSanity, LIMITS } from '../src/sanity.ts';

test('thresholds include the boundary and identify every below-limit metric', () => {
  assert.ok(checkSanity({ ...LIMITS }).every((c) => c.passed));
  const results = checkSanity({ makes: 49, models: 999, combinations: 5999, vehicles: 2199999, completeVehicleShare: 0.989 });
  assert.deepEqual(
    results.filter((c) => !c.passed).map((c) => c.key),
    Object.keys(LIMITS),
  );
});

test('empty and invalid catalogs fail clearly', () => {
  const empty = checkSanity(catalogTotals({ makes: [] }));
  assert.ok(empty.every((c) => !c.passed));
  assert.equal(empty.find((c) => c.key === 'completeVehicleShare')?.actual, null);
  for (const value of [
    null,
    {},
    { makes: [null] },
    { makes: [{ name: 'A', models: [] }] },
    { makes: [{ name: 'A', models: [{ name: 'B', years: [{ year: 2020, vehicles: -1, complete: true }] }] }] },
    { makes: [{ name: 'A', models: [{ name: 'B', years: [{ year: 2020, vehicles: 1, complete: 'true' }] }] }] },
  ]) {
    assert.throws(() => catalogTotals(value), /Invalid catalog/);
  }
});

const dimensions = Object.fromEntries(['length', 'width', 'height', 'mass'].map((key) => [key, { min: 1, median: 1, max: 1, n: 1 }]));

test('completeness is weighted by vehicles in complete groups', () => {
  const totals = catalogTotals({
    makes: [
      {
        name: 'A',
        models: [
          {
            name: 'B',
            years: [
              { year: 2020, vehicles: 99, complete: true, dimensions },
              { year: 2021, vehicles: 1, complete: false, dimensions: {} },
            ],
          },
        ],
      },
    ],
  });
  assert.equal(totals.completeVehicleShare, 0.99);
  assert.equal(checkSanity(totals).find((c) => c.key === 'completeVehicleShare')?.passed, true);
});

test('CLI reports missing and malformed catalog files', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join, resolve } = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'catalog-sanity-'));
  try {
    const run = () => spawnSync(process.execPath, [resolve('scripts/sanity.ts')], { cwd: dir, encoding: 'utf8' });
    let result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Missing dist\/catalog.json/);
    mkdirSync(join(dir, 'dist'));
    writeFileSync(join(dir, 'dist/catalog.json'), '{');
    result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /not valid JSON/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
