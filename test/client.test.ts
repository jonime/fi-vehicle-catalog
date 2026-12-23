import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createClient } from '../src/client.ts';
import type { CatalogIndex, MakeEntry, YearEntry } from '../src/types.ts';

test('shares index loads and recovers after a failed request', async () => {
  const indexUrl = 'index.json';
  const makeUrl = 'makes/toyota.json';
  const failure = new Error('Temporary index load failure');
  const index: CatalogIndex = {
    generatedAt: '2026-10-01',
    source: { url: 'https://example.com/archive.zip', size: 1024, lastModified: '2026-09-30' },
    makes: [{ name: 'Toyota', file: 'makes/toyota.json', models: 1, vehicles: 10 }],
  };
  const make: MakeEntry = { name: 'Toyota', models: [{ name: 'Corolla', years: [] }] };
  const requests: string[] = [];
  const client = createClient(async (url) => {
    requests.push(url);
    if (url === indexUrl) {
      if (requests.length === 1) throw failure;
      return index;
    }
    assert.equal(url, makeUrl);
    return make;
  });

  await Promise.all([assert.rejects(client.index(), (error) => error === failure), assert.rejects(client.makes(), (error) => error === failure)]);
  assert.deepEqual(requests, [indexUrl]);

  assert.deepEqual(await Promise.all([client.makes(), client.index()]), [['Toyota'], index]);
  assert.deepEqual(requests, [indexUrl, indexUrl]);

  assert.deepEqual(await client.models('Toyota'), ['Corolla']);
  assert.equal(await client.make('Toyota'), make);
  assert.deepEqual(await client.makes(), ['Toyota']);
  assert.deepEqual(requests, [indexUrl, indexUrl, makeUrl]);
});

function makeLoadFixture() {
  const toyotaFile = 'makes/toyota.json';
  const volkswagenFile = 'makes/volkswagen.json';
  const year: YearEntry = { year: 2018, vehicles: 10, complete: false, dimensions: {} };
  const toyota: MakeEntry = { name: 'Toyota', models: [{ name: 'Corolla', years: [year] }] };
  const volkswagen: MakeEntry = { name: 'Volkswagen', models: [{ name: 'Golf', years: [year] }] };
  const index: CatalogIndex = {
    generatedAt: '2026-10-01',
    source: { url: 'https://example.com/archive.zip', size: 1024, lastModified: '2026-09-30' },
    makes: [
      { name: 'Toyota', file: toyotaFile, models: 1, vehicles: 10 },
      { name: 'Volkswagen', file: volkswagenFile, models: 1, vehicles: 10 },
    ],
  };
  let resolveFirst!: (make: MakeEntry) => void;
  let rejectFirst!: (error: Error) => void;
  const firstToyota = new Promise<MakeEntry>((resolve, reject) => {
    resolveFirst = resolve;
    rejectFirst = reject;
  });
  const requests = new Map<string, number>();
  const client = createClient(async (file) => {
    const count = (requests.get(file) ?? 0) + 1;
    requests.set(file, count);
    if (file === 'index.json') return index;
    if (file === volkswagenFile) return volkswagen;
    assert.equal(file, toyotaFile);
    return count === 1 ? firstToyota : toyota;
  });
  const lookupToyota = () => Promise.all([client.models('Toyota'), client.years('Toyota', 'Corolla'), client.make('Toyota')]);
  return { client, index, lookupToyota, requests, resolveFirst, rejectFirst, toyota, toyotaFile, volkswagen, volkswagenFile, year };
}

test('shares a pending make load and caches its successful response', async () => {
  const { lookupToyota, requests, resolveFirst, toyota, toyotaFile, year } = makeLoadFixture();
  const pending = lookupToyota();
  // Let all three lookups reach the loader while the first response is held.
  await setImmediate();
  assert.deepEqual(
    requests,
    new Map([
      ['index.json', 1],
      [toyotaFile, 1],
    ]),
  );
  resolveFirst(toyota);
  assert.deepEqual(await pending, [['Corolla'], [year], toyota]);
  assert.deepEqual(await lookupToyota(), [['Corolla'], [year], toyota]);
  assert.deepEqual(
    requests,
    new Map([
      ['index.json', 1],
      [toyotaFile, 1],
    ]),
  );
});

test('rejects all waiting make lookups and only retries the failed file', async () => {
  const { client, index, lookupToyota, requests, rejectFirst, toyota, toyotaFile, volkswagen, volkswagenFile, year } = makeLoadFixture();
  assert.equal(await client.make('Volkswagen'), volkswagen);
  const failure = new Error('Temporary Toyota load failure');
  const pending = Promise.allSettled([client.models('Toyota'), client.years('Toyota', 'Corolla'), client.make('Toyota')]);
  await setImmediate();
  assert.deepEqual(
    requests,
    new Map([
      ['index.json', 1],
      [volkswagenFile, 1],
      [toyotaFile, 1],
    ]),
  );
  rejectFirst(failure);
  for (const result of await pending) {
    assert.equal(result.status, 'rejected');
    assert.equal(result.reason, failure);
  }

  assert.equal(await client.index(), index);
  assert.equal(await client.make('Volkswagen'), volkswagen);
  assert.deepEqual(await lookupToyota(), [['Corolla'], [year], toyota]);
  assert.deepEqual(
    requests,
    new Map([
      ['index.json', 1],
      [volkswagenFile, 1],
      [toyotaFile, 2],
    ]),
  );
});
