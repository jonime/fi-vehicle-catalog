import { readFileSync, writeFileSync } from 'node:fs';
import type { createReport } from '../src/report.ts';
import { catalogBuildSettings, marker } from './build-info.ts';

const reportPath = 'dist/catalog-baseline.json';
// Bump when the reported metrics change meaning or the artifact format changes.
const schema = 1;

type Report = ReturnType<typeof createReport>;
type Baseline = Pick<Report, 'catalog' | 'unmapped'> & {
  schema: number;
  commit: string;
  archiveSha256: string;
  sourcePassengerCars?: number;
  settings: ReturnType<typeof catalogBuildSettings>;
};

const metrics = [
  { label: 'Vehicles in groups with complete measurements', value: (report: Baseline) => report.catalog.completeVehicleShare, share: true },
  { label: 'Catalog vehicles', value: (report: Baseline) => report.catalog.vehicles },
  { label: 'Makes', value: (report: Baseline) => report.catalog.makes },
  { label: 'Models', value: (report: Baseline) => report.catalog.models },
  { label: 'Make/model/year combinations', value: (report: Baseline) => report.catalog.combinations },
  { label: 'Vehicles using automatic model naming', value: (report: Baseline) => report.unmapped.catalogVehicleShare, share: true },
  { label: 'Model naming worklist rows', value: (report: Baseline) => report.unmapped.rows },
];

function readBaseline(path: string, commit: string, proposed: Baseline): Baseline | string {
  let base: Baseline;
  try {
    base = JSON.parse(readFileSync(path, 'utf8')) as Baseline;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT'
      ? 'No catalog baseline artifact for the PR base commit and Traficom snapshot is available.'
      : 'The catalog baseline artifact could not be read.';
  }

  if (!base || base.schema !== proposed.schema) return 'The catalog baseline uses a different report format.';
  if (base.commit !== commit || base.archiveSha256 !== proposed.archiveSha256) {
    return 'The catalog baseline does not match the PR base commit and Traficom snapshot.';
  }
  if (base.settings?.minYear !== proposed.settings.minYear || base.settings?.minVehicles !== proposed.settings.minVehicles) {
    return 'The catalog baseline uses different build settings.';
  }
  if (!base.catalog || !base.unmapped) return 'The catalog baseline is missing report metrics.';
  for (const { value, share } of metrics) {
    const number = value(base);
    if (share && number === null) continue;
    if (typeof number !== 'number' || number < 0 || (share ? !Number.isFinite(number) || number > 1 : !Number.isSafeInteger(number))) {
      return 'The catalog baseline contains invalid report metrics.';
    }
  }
  return base;
}

function formatValue(value: number | null, share?: boolean): string {
  if (value === null) return 'unavailable';
  return share ? (value * 100).toFixed(2) + '%' : String(value);
}

function formatDelta(base: number | null, proposed: number | null, share?: boolean): string {
  if (base === null || proposed === null) return 'unavailable';
  const difference = proposed - base;
  const rounded = share ? (difference * 100).toFixed(2) : String(difference);
  const number = Number(rounded);
  const value = number === 0 && share ? '0.00' : rounded;
  return (number > 0 ? '+' : '') + value + (share ? ' pp' : '');
}

export function renderCatalogSummary(proposed: Baseline, baselinePath: string, baseCommit: string): string {
  const title = '### Traficom catalog\n\n';
  const notes =
    '\n\nPassenger-car coverage is the share of all M1/M1G vehicles in the Traficom snapshot included in the catalog. ' +
    'Automatic model naming counts published vehicles whose model name has no manual override.';
  // Both reports use the same archive, so older baselines can use the current build's source count.
  const sourceCount = proposed.sourcePassengerCars ?? 0;
  const displayMetrics = [
    {
      label: 'Passenger-car coverage',
      value: (report: Baseline) =>
        Number.isSafeInteger(sourceCount) && sourceCount > 0 && report.catalog.vehicles <= sourceCount ? report.catalog.vehicles / sourceCount : null,
      share: true,
    },
    ...metrics,
  ];
  const base = readBaseline(baselinePath, baseCommit, proposed);
  if (typeof base === 'string') {
    return (
      title +
      displayMetrics.map(({ label, value, share }) => '- ' + label + ': ' + formatValue(value(proposed), share)).join('\n') +
      notes +
      '\n\n' +
      base
    );
  }

  const table = ['| Metric | Base | PR | Change |', '| --- | ---: | ---: | ---: |'];
  for (const { label, value, share } of displayMetrics) {
    const before = value(base);
    const after = value(proposed);
    table.push('| ' + [label, formatValue(before, share), formatValue(after, share), formatDelta(before, after, share)].join(' | ') + ' |');
  }
  return title + table.join('\n') + notes;
}

if (import.meta.main) {
  const [command, first, second] = process.argv.slice(2);
  if (command === 'write' && first && second) {
    const { catalog, unmapped } = JSON.parse(readFileSync(0, 'utf8')) as Report;
    const { sourcePassengerCars } = JSON.parse(readFileSync(marker, 'utf8')) as Pick<Baseline, 'sourcePassengerCars'>;
    const baseline: Baseline = {
      schema,
      commit: first,
      archiveSha256: second,
      settings: catalogBuildSettings(),
      catalog,
      unmapped,
      ...(sourcePassengerCars === undefined ? {} : { sourcePassengerCars }),
    };
    writeFileSync(reportPath, JSON.stringify(baseline) + '\n');
  } else if (command === 'summary' && first && second) {
    const proposed = JSON.parse(readFileSync(reportPath, 'utf8')) as Baseline;
    console.log(renderCatalogSummary(proposed, second, first));
  } else {
    throw new Error('Use write <commit> <archive SHA-256> or summary <base commit> <baseline path>.');
  }
}
