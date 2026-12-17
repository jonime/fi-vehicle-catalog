import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { renderCatalogSummary } from '../scripts/catalog-baseline.ts';

test('catalog summary compares only compatible reports for the exact PR base', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-baseline-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'catalog-baseline.json');

  const base = {
    schema: 1,
    commit: 'base',
    archiveSha256: 'archive',
    settings: { minYear: 1950, minVehicles: 10 },
    catalog: { makes: 64, models: 1526, combinations: 9904, vehicles: 10000, completeVehicleShare: 0.9989 },
    unmapped: { rows: 16544, autoPrettifiedRows: 100, worklistVehicles: 9023, catalogVehicles: 9023, catalogVehicleShare: 0.9023 },
  };
  const proposed = { ...base, commit: 'proposed', unmapped: { ...base.unmapped, rows: 16416, catalogVehicleShare: 0.889 } };

  assert.match(renderCatalogSummary(proposed, path, base.commit), /No catalog baseline artifact/);

  writeFileSync(path, JSON.stringify(base));
  const summary = renderCatalogSummary(proposed, path, base.commit);
  assert.match(summary, /Unmapped share of catalog vehicles \| 90\.23% \| 88\.90% \| -1\.33 pp/);
  assert.match(summary, /Unmapped worklist rows \| 16544 \| 16416 \| -128/);
  assert.match(summary, /Complete vehicle share \| 99\.89% \| 99\.89% \| 0\.00 pp/);

  for (const [artifact, message] of [
    [{ ...base, commit: 'other' }, /PR base commit and Traficom snapshot/],
    [{ ...base, archiveSha256: 'other' }, /PR base commit and Traficom snapshot/],
    [{ ...base, settings: { ...base.settings, minYear: 1960 } }, /different build settings/],
    [{ ...base, schema: 2 }, /different report format/],
    [{ ...base, unmapped: { ...base.unmapped, rows: 'invalid' } }, /invalid report metrics/],
  ] as const) {
    writeFileSync(path, JSON.stringify(artifact));
    const fallback = renderCatalogSummary(proposed, path, base.commit);
    assert.match(fallback, message);
    assert.match(fallback, /Unmapped share of catalog vehicles: 88\.90%/);
    assert.doesNotMatch(fallback, /\| Base \| PR \| Change \|/);
  }
});
