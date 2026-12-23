import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateSearchQueries } from '../scripts/search-report.ts';
import type { SearchQueryFixture } from '../scripts/search-report.ts';

test('reports ranks with the default limit and keeps unavailable and negative cases out of the hit rates', () => {
  const selector = [
    { name: 'Other', models: ['Model C'] },
    {
      name: 'Make',
      models: ['Model A', 'Model B', 'Model C', 'Model D', 'Model E', 'Model F', 'Model G', 'Model H', 'Model I', 'Model J'],
      families: ['Line'],
    },
  ];
  const positive = ['Model A', 'Model C', 'Model D', 'Model J'].map((model) => ({
    query: 'make model',
    selection: 'model' as const,
    category: 'exploratory' as const,
    expected: { make: 'Make', model },
    reason: 'Rank within the make',
  }));
  const fixture: SearchQueryFixture = {
    positive: [
      ...positive,
      { ...positive[0], query: 'model', expected: { make: 'Make', model: 'Model J' } },
      { ...positive[0], selection: 'family', expected: { make: 'Make', model: 'Model A' } },
    ],
    negative: [
      { query: 'line', selection: 'family', category: 'exploratory', reason: 'Unexpected visible match' },
      { query: 'line', selection: 'model', category: 'exploratory', reason: 'Family is hidden in this mode' },
    ],
  };

  const report = evaluateSearchQueries(selector, fixture);
  assert.deepEqual(
    report.positive.map(({ rank }) => rank),
    [1, 3, 4, 10, 'miss', 'unavailable'],
  );
  assert.equal(report.positive[4].choices.length, 10);
  const model = { eligible: 5, unavailable: 0, first: { hits: 1, fraction: 1 / 5 }, topThree: { hits: 2, fraction: 2 / 5 } };
  const empty = { eligible: 0, first: { hits: 0, fraction: null }, topThree: { hits: 0, fraction: null } };
  assert.deepEqual(report.overall, { ...model, unavailable: 1 });
  assert.deepEqual(report.byMode, [
    { selection: 'model', ...model },
    { selection: 'family', ...empty, unavailable: 1 },
    { selection: 'hybrid', ...empty, unavailable: 0 },
  ]);
  assert.deepEqual(
    report.negative.map(({ passed, choices }) => ({ passed, choices })),
    [
      { passed: false, choices: [{ make: 'Make', model: 'Line' }] },
      { passed: true, choices: [] },
    ],
  );
});
