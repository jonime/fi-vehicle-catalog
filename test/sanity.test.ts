import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { MakeEntry, YearEntry } from '../src/types.ts';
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

function familyFixture() {
  const first: YearEntry = {
    year: 2020,
    vehicles: 10,
    complete: false,
    dimensions: { length: { min: 4000, median: 4000, max: 4000, n: 8 } },
  };
  const second: YearEntry = {
    year: 2020,
    vehicles: 12,
    complete: false,
    dimensions: {
      length: { min: 4500, median: 4700, max: 4800, n: 12 },
      width: { min: 1800, median: 1800, max: 1800, n: 12 },
    },
  };
  const later: YearEntry = {
    year: 2021,
    vehicles: 14,
    complete: false,
    dimensions: { width: { min: 1800, median: 1900, max: 2000, n: 14 } },
  };
  const familyYear: YearEntry = {
    year: 2020,
    vehicles: 22,
    complete: false,
    dimensions: {
      length: { min: 4000, median: 4600, max: 4800, n: 20 },
      width: { min: 1800, median: 1800, max: 1800, n: 12 },
    },
  };
  const models = [
    { name: 'Série', family: 'Série', years: [first] },
    { name: 'Série Touring', family: 'Série', years: [second, later] },
    { name: 'Serie', years: [structuredClone(first)] },
  ];
  const family = { name: 'Série', models: ['Série', 'Série Touring'], years: [familyYear, structuredClone(later)] };
  const make: MakeEntry = { name: 'A', models, families: [family] };
  const makes = [make, { name: 'B', models: [{ name: 'Série', years: [structuredClone(first)] }] }];
  return { makes, make, models, first, family, familyYear };
}

test('families can self-map and pool partial measurements without changing published model totals', () => {
  const { makes, make } = familyFixture();
  const totals = catalogTotals({ makes });
  assert.deepEqual(totals, { makes: 2, models: 4, combinations: 5, vehicles: 56, completeVehicleShare: 0 });
  delete make.families;
  for (const model of make.models) delete model.family;
  assert.deepEqual(catalogTotals({ makes }), totals);
});

const invalidCatalogs: Array<[string, (fixture: ReturnType<typeof familyFixture>) => void, RegExp]> = [
  ['inverted bounds', ({ first }) => (first.dimensions.length!.min = 4100), /model "Série" year 2020 measurement "length".*min ≤ median ≤ max/],
  [
    'median outside the range',
    ({ familyYear }) => (familyYear.dimensions.length!.median = 4900),
    /family "Série" year 2020 measurement "length".*min ≤ median ≤ max/,
  ],
  ['nonfinite measurements', ({ first }) => (first.dimensions.length!.max = Infinity), /year 2020 measurement "length".*finite/],
  ['excessive samples', ({ first }) => (first.dimensions.length!.n = 11), /model "Série" year 2020 measurement "length".*sample count/],
  ['fractional samples', ({ familyYear }) => (familyYear.dimensions.width!.n = 1.5), /family "Série" year 2020 measurement "width".*sample count/],
  ['zero samples', ({ first }) => (first.dimensions.length!.n = 0), /model "Série" year 2020 measurement "length".*sample count/],
  ['incorrect family completeness', ({ familyYear }) => (familyYear.complete = true), /family "Série" year 2020 completeness/],
  ['duplicate makes', ({ makes, make }) => makes.push(make), /duplicate make "A"/],
  ['duplicate models', ({ models }) => models.push(models[0]), /duplicate make "A" model "Série"/],
  ['duplicate families', ({ make, family }) => make.families!.push(family), /duplicate make "A" family "Série"/],
  ['duplicate model years', ({ models, first }) => models[0].years.push(first), /duplicate make "A" model "Série" year 2020/],
  ['duplicate family years', ({ family, familyYear }) => family.years.push(familyYear), /duplicate make "A" family "Série" year 2020/],
  ['empty membership', ({ family }) => (family.models = []), /family "Série" must list at least one member/],
  ['duplicate member', ({ family }) => family.models.push('Série'), /duplicate make "A" family "Série" member "Série"/],
  ['unpublished member', ({ family }) => family.models.push('SÉRIE'), /family "Série" member "SÉRIE" is not a published model/],
  ['member mapped elsewhere', ({ models }) => (models[1].family = 'Other'), /family "Série" member "Série Touring" does not map back/],
  ['unlisted mapped model', ({ models }) => (models[2].family = 'Série'), /model "Serie" is not listed in family "Série"/],
  ['absent family for a mapped model', ({ make }) => delete make.families, /model "Série" is not listed in family "Série"/],
  ['shared name without a self-mapping', ({ models }) => delete models[0].family, /family "Série" shares a name with a model/],
  ['missing family year', ({ family }) => family.years.pop(), /family "Série" is missing member year 2021/],
  ['extra family year', ({ family }) => family.years.push({ ...family.years[1], year: 2022 }), /family "Série" year 2022 has no published members/],
  ['incorrect vehicle total', ({ familyYear }) => (familyYear.vehicles = 23), /family "Série" year 2020 vehicle count.*22/],
  [
    'incorrect sample total',
    ({ familyYear }) => (familyYear.dimensions.length!.n = 19),
    /family "Série" year 2020 measurement "length".*member total of 20/,
  ],
  ['incorrect minimum', ({ familyYear }) => (familyYear.dimensions.length!.min = 4100), /family "Série" year 2020 measurement "length" range/],
  ['incorrect maximum', ({ familyYear }) => (familyYear.dimensions.length!.max = 4900), /family "Série" year 2020 measurement "length" range/],
  ['missing family measurement', ({ familyYear }) => delete familyYear.dimensions.width, /family "Série" year 2020 is missing measurement "width"/],
  [
    'measurement without samples',
    ({ familyYear }) => (familyYear.dimensions.mass = { min: 1000, median: 1000, max: 1000, n: 1 }),
    /family "Série" year 2020 measurement "mass" has no member samples/,
  ],
];

for (const [description, corrupt, error] of invalidCatalogs) {
  test(`rejects ${description}`, () => {
    const fixture = familyFixture();
    corrupt(fixture);
    assert.throws(() => catalogTotals(fixture), error);
  });
}

test('CLI reports missing, malformed, and invalid catalog files', async () => {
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
    const { makes, familyYear } = familyFixture();
    familyYear.dimensions.width!.n = 13;
    writeFileSync(join(dir, 'dist/catalog.json'), JSON.stringify({ makes }));
    result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /make "A" family "Série" year 2020 measurement "width" sample count/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
