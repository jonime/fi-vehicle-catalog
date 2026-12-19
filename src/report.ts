import { parse } from 'csv-parse/sync';
import type { MakeEntry } from './types.ts';

export interface UnmappedRow {
  make: string;
  model: string;
  vehicles: number;
  allCaps: boolean;
  key: string;
  catalogVehicles: number;
}

export function parseWorklist(csv: string): UnmappedRow[] {
  const records = parse(csv, { columns: true, skip_empty_lines: true, bom: true }) as Record<string, string>[];
  // Check the header even for an empty worklist.
  const header = parse(csv, { to_line: 1, bom: true })[0] as string[] | undefined;
  if (!header || !['make', 'model', 'vehicles', 'allCaps', 'key', 'catalogVehicles'].every((name) => header.includes(name))) {
    throw new Error('Worklist schema is outdated or invalid; run pnpm run build to regenerate dist/unmapped.csv.');
  }
  return records.map((r) => {
    const vehicles = Number(r.vehicles),
      catalogVehicles = Number(r.catalogVehicles);
    if (!r.make || !r.key || !/^\d+$/.test(r.vehicles) || !/^\d+$/.test(r.catalogVehicles) || !['true', 'false'].includes(r.allCaps)) {
      throw new Error('Invalid worklist row; run pnpm run build to regenerate dist/unmapped.csv.');
    }
    return { make: r.make, model: r.model, vehicles, allCaps: r.allCaps === 'true', key: r.key, catalogVehicles };
  });
}

export function aggregateCatalog(makes: MakeEntry[]) {
  let models = 0,
    combinations = 0,
    vehicles = 0,
    completeVehicles = 0;
  const byMake = makes.map((make) => {
    let count = 0;
    models += make.models.length;
    for (const model of make.models)
      for (const year of model.years) {
        combinations++;
        count += year.vehicles;
        vehicles += year.vehicles;
        if (year.complete) completeVehicles += year.vehicles;
      }
    return { make: make.name, catalogVehicles: count };
  });
  return {
    catalog: { makes: makes.length, models, combinations, vehicles, completeVehicleShare: vehicles ? completeVehicles / vehicles : null },
    byMake,
  };
}

export function createReport(makes: MakeEntry[], rows: UnmappedRow[], top = 20) {
  const { catalog, byMake } = aggregateCatalog(makes);
  const makeMap = new Map(byMake.map((m) => [m.make, { ...m, unmappedCatalogVehicles: 0, worklistVehicles: 0 }]));
  let autoPrettifiedRows = 0,
    worklistVehicles = 0,
    catalogVehicles = 0;
  for (const row of rows) {
    autoPrettifiedRows += Number(row.allCaps);
    worklistVehicles += row.vehicles;
    catalogVehicles += row.catalogVehicles;
    const make = makeMap.get(row.make) ?? { make: row.make, catalogVehicles: 0, unmappedCatalogVehicles: 0, worklistVehicles: 0 };
    make.worklistVehicles += row.vehicles;
    make.unmappedCatalogVehicles += row.catalogVehicles;
    makeMap.set(row.make, make);
  }
  const perMake = [...makeMap.values()].sort((a, b) => b.worklistVehicles - a.worklistVehicles || a.make.localeCompare(b.make));
  const topMakes = perMake.filter((m) => m.worklistVehicles > 0).slice(0, top);
  const topModels = [...rows].sort((a, b) => b.vehicles - a.vehicles || a.make.localeCompare(b.make) || a.key.localeCompare(b.key)).slice(0, top);
  return {
    catalog,
    unmapped: {
      rows: rows.length,
      autoPrettifiedRows,
      worklistVehicles,
      catalogVehicles,
      catalogVehicleShare: catalog.vehicles ? catalogVehicles / catalog.vehicles : null,
    },
    perMake,
    topMakes,
    topModels,
  };
}
