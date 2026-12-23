import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { buildCatalog } from '../src/catalog.ts';
import { createClient, type SelectionMode } from '../src/client.ts';

test('builds families from published variant measurements and serves all selection modes', async (t) => {
  const mappingsDir = mkdtempSync(join(tmpdir(), 'catalog-families-'));
  t.after(() => rmSync(mappingsDir, { recursive: true, force: true }));
  const mapping = (name: string, value: string) => writeFileSync(join(mappingsDir, name + '.csv'), value + '\n');
  mapping('make-aliases', 'key,make\nACME,Acme');
  mapping('excluded-makes', 'make,reason');
  mapping('model-overrides', 'make,key,model\nAcme,RUNNER 2,Runner Two');
  mapping('model-rules', 'make,pattern,replacement,targetMake\nAcme, TRIM$,,');
  mapping('model-families', 'make,model,family\nAcme,Runner 1,Runner\nAcme,Runner Two,Runner\nAcme,Runner 3,Runner');
  const header =
    'ajoneuvoluokka;merkkiSelvakielinen;kayttoonottopvm;kaupallinenNimi;ajonKokPituus;ajonLeveys;ajonKorkeus;omamassa;teknSuurSallKokmassa;tieliikSuurSallKokmassa';
  const csv = [
    header,
    ...Array(3).fill('M1;ACME;20180101;Runner 1;4800;1850;;2000;2300;'),
    ...Array(2).fill('M1;ACME;20180101;Runner 2 Trim;4200;1750;1400;1600;2100;2200'),
    ...Array(2).fill('M1;ACME;20190101;Runner 1;4900;1850;0;2100;2300;'),
    'M1;ACME;20190101;Runner 3;4200;1750;1500;1600;2100;2200',
    ...Array(2).fill('M1;ACME;20180101;Solo;4000;1650;1400;1450;1900;1900'),
    ...Array(2).fill('M1;Other;20180101;Solo;4000;1650;1400;1450;1900;1900'),
  ].join('\n');
  const build = (input = csv) => buildCatalog(Readable.from([input]), { mappingsDir, minVehicles: 2, minYear: 1950 });
  const result = await build();
  const [acme, other] = result.makes;
  const [runner] = acme.families!;
  assert.deepEqual(runner.models, ['Runner 1', 'Runner Two']);
  assert.deepEqual(runner.years[0], {
    year: 2018,
    vehicles: 5,
    complete: true,
    dimensions: {
      length: { median: 4800, min: 4200, max: 4800, n: 5 },
      width: { median: 1850, min: 1750, max: 1850, n: 5 },
      height: { median: 1400, min: 1400, max: 1400, n: 2 },
      mass: { median: 2000, min: 1600, max: 2000, n: 5 },
      technicalMaxMass: { median: 2300, min: 2100, max: 2300, n: 5 },
      legalMaxMass: { median: 2200, min: 2200, max: 2200, n: 2 },
    },
  });
  assert.equal(runner.years[1].vehicles, 2);
  assert.equal(runner.years[1].complete, false);
  assert.equal(runner.years[1].dimensions.height, undefined);
  assert.equal(runner.years[1].dimensions.legalMaxMass, undefined);
  assert.equal(other.families, undefined);

  const index = { makes: result.makes.map(({ name }) => ({ name, file: name })) };
  const loader = async (file: string) => (file === 'index.json' ? index : result.makes.find(({ name }) => name === file));
  const models = createClient(loader);
  assert.deepEqual(await models.models('Acme'), ['Runner 1', 'Runner Two', 'Solo']);
  assert.equal((await models.vehicle('Acme', 'Runner Two', 2018))?.dimensions.length?.median, 4200);
  assert.deepEqual(await models.years('Acme', 'Runner'), []);

  for (const selection of ['model', 'family', 'hybrid'] satisfies SelectionMode[]) {
    const requests: string[] = [];
    const client = createClient(
      (file) => {
        requests.push(file);
        return loader(file);
      },
      { selection },
    );
    await t.test(`${selection} lookups handle unknown makes, choices and years`, async () => {
      assert.equal(await client.make('Unknown'), undefined);
      assert.deepEqual(await client.models('Unknown'), []);
      assert.deepEqual(await client.years('Unknown', 'Runner'), []);
      assert.equal(await client.vehicle('Unknown', 'Runner', 2018), undefined);
      assert.deepEqual(await client.families('Unknown'), []);
      assert.deepEqual(await client.variants('Unknown', 'Runner'), []);
      assert.equal(await client.variant('Unknown', 'Runner 1', 2018), undefined);
      assert.deepEqual(requests, ['index.json']);

      assert.deepEqual(await client.years('Acme', 'Unknown'), []);
      assert.equal(await client.vehicle('Acme', 'Unknown', 2018), undefined);
      assert.deepEqual(await client.variants('Acme', 'Unknown'), []);
      assert.equal(await client.variant('Acme', 'Unknown', 2018), undefined);

      const choice = selection === 'model' ? 'Runner 1' : 'Runner';
      assert.equal(await client.vehicle('Acme', choice, 2020), undefined);
      assert.deepEqual(await client.variants('Acme', 'Runner', 2020), []);
      assert.equal(await client.variant('Acme', 'Runner Two', 2019), undefined);
    });
    assert.deepEqual(await client.families('Acme'), ['Runner', 'Solo']);
    assert.deepEqual(await client.variants('Acme', 'Runner'), ['Runner 1', 'Runner Two']);
    assert.deepEqual(await client.variants('Acme', 'Runner', 2019), ['Runner 1']);
    assert.deepEqual(await client.variants('Acme', 'Runner Two'), []);
    assert.equal((await client.variant('Acme', 'Runner Two', 2018))?.vehicles, 2);
    assert.deepEqual(await client.models('Other'), ['Solo']);
    assert.deepEqual(await client.variants('Other', 'Solo', 2018), ['Solo']);
    assert.equal(await client.vehicle('Other', 'Solo', 2018), other.models[0].years[0]);
    if (selection === 'model') continue;
    assert.deepEqual(await client.models('Acme'), ['Runner', 'Solo']);
    assert.equal(await client.vehicle('Acme', 'Runner', 2018), runner.years[0]);
    assert.equal(await client.vehicle('Acme', 'Solo', 2018), acme.models[2].years[0]);
  }

  const standalone = '\nM1;ACME;20180101;Runner'.repeat(2);
  await assert.rejects(() => build(csv + standalone), /family Runner conflicts with published model Runner/);
});
