import assert from 'node:assert/strict';
import test from 'node:test';
import { createCatalogClient, type CatalogIndex, type MakeEntry } from '../src/index.ts';

test('shares index loads and recovers after a failed request', async () => {
  const indexUrl = '/data/index.json';
  const makeUrl = '/data/makes/toyota.json';
  const failure = new Error('Temporary index load failure');
  const index: CatalogIndex = {
    generatedAt: '2026-10-01',
    source: { url: 'https://example.com/archive.zip', size: 1024, lastModified: '2026-09-30' },
    makes: [{ name: 'Toyota', file: 'makes/toyota.json', models: 1, vehicles: 10 }],
  };
  const make: MakeEntry = { name: 'Toyota', models: [{ name: 'Corolla', years: [] }] };
  const requests: string[] = [];
  const client = createCatalogClient({
    baseUrl: '/data',
    fetchJson: async (url) => {
      requests.push(url);
      if (url === indexUrl) {
        if (requests.length === 1) throw failure;
        return index;
      }
      assert.equal(url, makeUrl);
      return make;
    },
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
