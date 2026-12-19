import { readFileSync } from 'node:fs';
import { createReport, parseWorklist } from '../src/report.ts';
import type { Catalog } from '../src/types.ts';

try {
  let top = 20,
    json = false;
  for (const arg of process.argv.slice(2)) {
    if (arg === '--json') json = true;
    else if (/^--top=\d+$/.test(arg) && Number.isSafeInteger(Number(arg.slice(6)))) top = Number(arg.slice(6));
    else throw new Error(`Unknown option ${arg}. Use --json and/or --top=N.`);
  }
  let catalog: Catalog, csv: string;
  try {
    catalog = JSON.parse(readFileSync('dist/catalog.json', 'utf8')) as Catalog;
    csv = readFileSync('dist/unmapped.csv', 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      throw new Error('Missing catalog output; run pnpm run download && pnpm run build to generate dist/catalog.json and dist/unmapped.csv.');
    throw error;
  }
  const report = createReport(catalog.makes, parseWorklist(csv), top);
  if (json) console.log(JSON.stringify(report));
  else {
    const percent = (n: number | null) => (n === null ? 'unavailable' : `${(n * 100).toFixed(2)}%`);
    const c = report.catalog,
      u = report.unmapped;
    console.log(`Catalog: ${c.makes} makes, ${c.models} models, ${c.combinations} combinations, ${c.vehicles} vehicles`);
    console.log(`Complete vehicle share: ${percent(c.completeVehicleShare)}`);
    console.log(
      `Unmapped: ${u.rows} rows, ${u.autoPrettifiedRows} auto-prettified, ${u.worklistVehicles} worklist vehicles, ${u.catalogVehicles} catalog vehicles (${percent(u.catalogVehicleShare)})`,
    );
    console.log(`\nTop ${top} makes (worklist; catalog; unmapped catalog vehicles):`);
    for (const m of report.topMakes) console.log(`${m.make}: ${m.worklistVehicles}; ${m.catalogVehicles}; ${m.unmappedCatalogVehicles}`);
    console.log(`\nTop ${top} models (worklist; unmapped catalog vehicles):`);
    for (const m of report.topModels) console.log(`${m.make} ${m.model} [${m.key}]: ${m.vehicles}; ${m.catalogVehicles}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
