import { aggregateCatalog } from './report.ts';
import type { MakeEntry } from './types.ts';

export const LIMITS = { makes: 50, models: 1000, combinations: 6000, vehicles: 2200000, completeVehicleShare: 0.99 } as const;

type Totals = ReturnType<typeof aggregateCatalog>['catalog'];

/** Validate the fields used for aggregation before trusting the generated output. */
export function catalogTotals(value: unknown): Totals {
  if (!value || typeof value !== 'object' || !('makes' in value) || !Array.isArray(value.makes)) {
    throw new Error('Invalid catalog: makes must be an array.');
  }
  for (const [i, make] of value.makes.entries()) {
    if (!make || typeof make.name !== 'string' || !make.name.trim() || !Array.isArray(make.models) || make.models.length === 0) {
      throw new Error(`Invalid catalog: make ${i + 1} must have a name and at least one model.`);
    }
    for (const [j, model] of make.models.entries()) {
      if (!model || typeof model.name !== 'string' || !model.name.trim() || !Array.isArray(model.years) || model.years.length === 0) {
        throw new Error(`Invalid catalog: model ${j + 1} of ${make.name} must have a name and at least one year.`);
      }
      for (const year of model.years) {
        if (
          !year ||
          !Number.isInteger(year.year) ||
          !Number.isSafeInteger(year.vehicles) ||
          year.vehicles <= 0 ||
          typeof year.complete !== 'boolean'
        ) {
          throw new Error(`Invalid catalog: ${make.name} ${model.name} has an invalid year, vehicle count, or completeness flag.`);
        }
        if (!year.dimensions || typeof year.dimensions !== 'object' || Array.isArray(year.dimensions)) {
          throw new Error(`Invalid catalog: ${make.name} ${model.name} has invalid dimensions.`);
        }
        for (const stats of Object.values(year.dimensions)) {
          if (
            !stats ||
            typeof stats !== 'object' ||
            !['median', 'min', 'max'].every(
              (key) => typeof (stats as Record<string, unknown>)[key] === 'number' && Number.isFinite((stats as Record<string, number>)[key]),
            ) ||
            !Number.isSafeInteger((stats as Record<string, number>).n) ||
            (stats as Record<string, number>).n <= 0
          ) {
            throw new Error(`Invalid catalog: ${make.name} ${model.name} has invalid dimension statistics.`);
          }
        }
        if (year.complete !== ['length', 'width', 'height', 'mass'].every((dim) => dim in year.dimensions)) {
          throw new Error(`Invalid catalog: ${make.name} ${model.name} completeness does not match its dimensions.`);
        }
      }
    }
  }
  return aggregateCatalog(value.makes as MakeEntry[]).catalog;
}

/** Return all checks so callers can display actual values even on failure. */
export function checkSanity(totals: Totals) {
  return (Object.keys(LIMITS) as (keyof typeof LIMITS)[]).map((key) => {
    const actual = totals[key];
    const limit = LIMITS[key];
    return { key, actual, limit, passed: actual !== null && Number.isFinite(actual) && actual >= limit };
  });
}
