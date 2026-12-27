import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Readable } from 'node:stream';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCatalog } from '../src/catalog.ts';
import { createReport, parseWorklist } from '../src/report.ts';

test('parses quoted worklist and calculates published vehicle shares', () => {
  const rows = parseWorklist('make,model,vehicles,allCaps,key,catalogVehicles\n"A, B","Model ""X""",19,true,"X, Y",10\n');
  const report = createReport(
    [{ name: 'A, B', models: [{ name: 'Model "X"', years: [{ year: 2020, vehicles: 10, complete: true, dimensions: {} }] }] }],
    rows,
  );
  assert.equal(rows[0].model, 'Model "X"');
  assert.equal(rows[0].key, 'X, Y');
  assert.equal(report.unmapped.worklistVehicles, 19);
  assert.equal(report.unmapped.catalogVehicleShare, 1);
  assert.equal(report.catalog.completeVehicleShare, 1);
  assert.equal(report.perMake[0].unmappedCatalogVehicles, 10);
  assert.throws(() => parseWorklist('make,model,vehicles,allCaps\n'), /npm run build/);
});

test('empty catalog shares are unavailable', () => {
  const report = createReport([], []);
  assert.equal(report.catalog.completeVehicleShare, null);
  assert.equal(report.unmapped.catalogVehicleShare, null);
});

test('keeps individual unmapped keys when display names merge into a published group', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-report-'));
  try {
    writeFileSync(join(dir, 'make-aliases.csv'), 'key,make\n');
    writeFileSync(join(dir, 'excluded-makes.csv'), 'make,reason\n');
    writeFileSync(join(dir, 'model-families.csv'), 'make,model,family\n');
    writeFileSync(join(dir, 'model-rules.csv'), 'make,pattern,replacement,targetMake\n');
    writeFileSync(join(dir, 'model-overrides.csv'), 'make,key,model\nExample,OTHER,FOO\n');
    const header = 'ajoneuvoluokka;korityyppi;merkkiSelvakielinen;kayttoonottopvm;kaupallinenNimi\n';
    const row = (year: number, model: string) => `M1;;Example;${year}0101;${model}\n`;
    const csv = header + row(2020, 'FOO').repeat(4) + row(2020, 'OTHER').repeat(6) + row(2021, 'FOO').repeat(9);
    const result = await buildCatalog(Readable.from([csv]), { mappingsDir: dir, minVehicles: 10, minYear: 1950 });
    const [year] = result.makes[0].models[0].years;
    assert.equal(year.vehicles, 10);
    assert.equal(year.complete, false);
    assert.deepEqual(year.dimensions, {});
    assert.deepEqual(
      result.unmapped.map(({ key, vehicles, catalogVehicles }) => ({ key, vehicles, catalogVehicles })),
      [{ key: 'FOO', vehicles: 13, catalogVehicles: 4 }],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
