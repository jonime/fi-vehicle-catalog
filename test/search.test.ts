import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SearchQueryFixture } from '../scripts/search-report.ts';
import { createVehicleSearch } from '../src/search.ts';
import queryFixture from './fixtures/search-queries.json' with { type: 'json' };

const selector = [
  { name: 'BMW', models: ['320d xDrive', '320d', 'i3', '320d'], families: ['3 Series', 'i3'] },
  { name: 'Mercedes-Benz', models: ['C 200 CDI', 'C 200'] },
  { name: 'Škoda', models: ['Octavia Combi', 'Octavia'] },
  { name: 'Toyota', models: ['C-HR', 'Corolla'] },
  { name: 'Volkswagen', models: ['Golf Variant', 'Golf'] },
];

test('preserves the documented search examples from the query fixture', () => {
  const { positive, negative } = queryFixture as SearchQueryFixture;
  for (const { query, selection, expected } of positive.filter(({ category }) => category === 'documented')) {
    const results = createVehicleSearch(selector, { selection })(query);
    assert.ok(
      results.some(({ make, model }) => make === expected.make && model === expected.model),
      `${selection}: ${query}`,
    );
  }
  for (const { query, selection } of negative.filter(({ category }) => category === 'documented')) {
    assert.deepEqual(createVehicleSearch(selector, { selection })(query), [], `${selection}: ${query}`);
  }
});

test('matches canonical names using accents, case, punctuation and shopper aliases', () => {
  const search = createVehicleSearch(selector);
  for (const [query, make, model] of [
    ['sKÓda oct', 'Škoda', 'Octavia Combi'],
    ['VW goLF', 'Volkswagen', 'Golf'],
    ['Volkswagen Golf', 'Volkswagen', 'Golf'],
    ['  TOYOTA cHr! ', 'Toyota', 'C-HR'],
    ['Mercedes C-200', 'Mercedes-Benz', 'C 200'],
    ['mercedes benz c200', 'Mercedes-Benz', 'C 200'],
    ['octavia', 'Škoda', 'Octavia'],
    ['c hr', 'Toyota', 'C-HR'],
  ]) {
    assert.deepEqual(search(query)[0], { make, model }, query);
  }
  for (const query of ['', ' \t!', '\u0301', 'unpublished', 'avia', 'octavia skoda']) assert.deepEqual(search(query), [], query);
});

test('ranks exact matches before prefixes and keeps selector order within each rank', () => {
  const search = createVehicleSearch([...selector, { name: 'Other', models: ['320d Sport', '320d'] }, { name: 'BMW', models: ['320d'] }]);
  assert.deepEqual(search('320d'), [
    { make: 'BMW', model: '320d' },
    { make: 'Other', model: '320d' },
    { make: 'BMW', model: '320d xDrive' },
    { make: 'Other', model: '320d Sport' },
  ]);
  assert.deepEqual(
    search('BMW 32').map(({ model }) => model),
    ['320d xDrive', '320d'],
  );
  assert.deepEqual(
    search('bmw 320d').map(({ model }) => model),
    ['320d', '320d xDrive'],
  );
  assert.deepEqual(
    search('skoda octavia').map(({ model }) => model),
    ['Octavia', 'Octavia Combi'],
  );
  assert.deepEqual(createVehicleSearch([{ name: 'A', models: ['AA'] }])('aa'), [{ make: 'A', model: 'AA' }]);
});

test('searches only visible choices in each selection mode', () => {
  const individual = createVehicleSearch(selector, { selection: 'model' });
  assert.deepEqual(individual('bmw 3 ser'), []);
  for (const selection of ['family', 'hybrid'] as const) {
    const search = createVehicleSearch(selector, { selection, limit: 5 });
    assert.deepEqual(search('bmw 3 ser'), [{ make: 'BMW', model: '3 Series' }]);
    assert.deepEqual(search('bmw 320d'), []);
    assert.deepEqual(search('bmw i3'), [{ make: 'BMW', model: 'i3' }]);
    assert.deepEqual(search('toyota chr'), [{ make: 'Toyota', model: 'C-HR' }]);
  }
});

test('ranks the Mercedes-Benz alias alongside competing prefixes without duplicating models', () => {
  const mercedes = { name: 'Mercedes-Benz', models: ['C 200 Coupé', 'C 200', 'E 220 d', 'C 200'], families: ['C-Class', 'E-Class'] };
  const aliasSelector = [{ name: 'Other', models: ['MB C 200 Sport'] }, mercedes];
  const search = createVehicleSearch(aliasSelector);
  const c200 = { make: 'Mercedes-Benz', model: 'C 200' };
  const coupe = { make: 'Mercedes-Benz', model: 'C 200 Coupé' };
  const competing = { make: 'Other', model: 'MB C 200 Sport' };
  assert.deepEqual(search('  M.B. C-200! '), [c200, competing, coupe]);
  assert.deepEqual(search('mb c2'), [competing, coupe, c200]);
  assert.deepEqual(search('mb c200 coupe'), [coupe]);
  assert.deepEqual(search('mb e220 d'), search('Mercedes-Benz E 220 d'));
  assert.deepEqual(search('mb e220 d'), [{ make: 'Mercedes-Benz', model: 'E 220 d' }]);
  assert.deepEqual(createVehicleSearch(aliasSelector, { limit: 1 })('mb c200'), [c200]);
  assert.deepEqual(search('mb c-class'), []);

  for (const selection of ['family', 'hybrid'] as const) {
    const grouped = createVehicleSearch([mercedes], { selection });
    assert.deepEqual(grouped('mb c-class'), [{ make: 'Mercedes-Benz', model: 'C-Class' }]);
    assert.deepEqual(grouped('mb c200'), []);
    assert.deepEqual(grouped('mb c diesel'), []);
  }
});

test('limits ranked, unique results and returns fresh arrays and objects', () => {
  const search = createVehicleSearch(selector, { limit: 1 });
  const results = search('320d');
  assert.deepEqual(results, [{ make: 'BMW', model: '320d' }]);
  results[0].model = 'changed';
  results.pop();
  assert.deepEqual(search('320d'), [{ make: 'BMW', model: '320d' }]);
  const many = createVehicleSearch([{ name: 'Make', models: Array.from({ length: 11 }, (_, i) => `Model ${i}`) }]);
  assert.equal(many('model').length, 10);
  for (const limit of [0, -1, 1.5, Infinity, NaN]) assert.throws(() => createVehicleSearch(selector, { limit }), RangeError);
});
