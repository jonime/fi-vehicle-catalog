import { aggregateCatalog } from './report.ts';
import type { DimStats, MakeEntry, ModelEntry, YearEntry } from './types.ts';

export const LIMITS = { makes: 50, models: 1000, combinations: 6000, vehicles: 2200000, completeVehicleShare: 0.99 } as const;

type Totals = ReturnType<typeof aggregateCatalog>['catalog'];
type ValidatedModel = Pick<ModelEntry, 'family' | 'years'>;

function invalid(message: string): never {
  throw new Error(`Invalid catalog: ${message}.`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function addUnique<T>(seen: Set<T>, value: T, description: string) {
  if (seen.has(value)) invalid(`duplicate ${description}`);
  seen.add(value);
}

function validateMeasurement(stats: unknown, vehicles: number, label: string) {
  if (!isRecord(stats)) invalid(`${label} must contain measurement statistics`);
  const { min, median, max, n } = stats;
  if (typeof min !== 'number' || typeof median !== 'number' || typeof max !== 'number' || ![min, median, max].every(Number.isFinite)) {
    invalid(`${label} must have finite min, median, and max values`);
  }
  if (min > median || median > max) invalid(`${label} must satisfy min ≤ median ≤ max`);
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1 || n > vehicles) {
    invalid(`${label} sample count must be an integer from 1 to ${vehicles}`);
  }
}

function validateYears(value: unknown, label: string): YearEntry[] {
  if (!Array.isArray(value) || value.length === 0) invalid(`${label} must have at least one year`);
  const seen = new Set<number>();
  for (const entry of value as unknown[]) {
    if (!isRecord(entry) || typeof entry.year !== 'number' || !Number.isInteger(entry.year)) invalid(`${label} has an invalid year`);
    const { year, vehicles, complete, dimensions } = entry;
    const yearLabel = `${label} year ${year}`;
    addUnique(seen, year, yearLabel);
    if (typeof vehicles !== 'number' || !Number.isSafeInteger(vehicles) || vehicles <= 0) {
      invalid(`${yearLabel} has an invalid vehicle count`);
    }
    if (!isRecord(dimensions)) invalid(`${yearLabel} has invalid dimensions`);
    for (const [dimension, stats] of Object.entries(dimensions)) {
      validateMeasurement(stats, vehicles, `${yearLabel} measurement ${JSON.stringify(dimension)}`);
    }
    if (complete !== ['length', 'width', 'height', 'mass'].every((dim) => Object.hasOwn(dimensions, dim))) {
      invalid(`${yearLabel} completeness does not match its dimensions`);
    }
  }
  return value as YearEntry[];
}

function validateFamilyYear(entry: YearEntry, members: YearEntry[], label: string) {
  let vehicles = 0;
  const pooled = new Map<string, Pick<DimStats, 'min' | 'max' | 'n'>>();
  for (const member of members) {
    vehicles += member.vehicles;
    for (const [dimension, { min, max, n }] of Object.entries(member.dimensions)) {
      const expected = pooled.get(dimension);
      if (expected) {
        expected.min = Math.min(expected.min, min);
        expected.max = Math.max(expected.max, max);
        expected.n += n;
      } else {
        pooled.set(dimension, { min, max, n });
      }
    }
  }
  if (entry.vehicles !== vehicles) invalid(`${label} vehicle count must equal the member total of ${vehicles}`);
  for (const [dimension, stats] of Object.entries(entry.dimensions)) {
    const measurementLabel = `${label} measurement ${JSON.stringify(dimension)}`;
    const expected = pooled.get(dimension);
    if (!expected) invalid(`${measurementLabel} has no member samples`);
    if (stats.n !== expected.n) invalid(`${measurementLabel} sample count must equal the member total of ${expected.n}`);
    if (stats.min !== expected.min || stats.max !== expected.max) invalid(`${measurementLabel} range must match the member range`);
    pooled.delete(dimension);
  }
  const missingDimension = pooled.keys().next().value;
  if (missingDimension !== undefined) invalid(`${label} is missing measurement ${JSON.stringify(missingDimension)} reported by a member`);
}

function validateFamilies(value: unknown, models: Map<string, ValidatedModel>, makeLabel: string) {
  if (value !== undefined && !Array.isArray(value)) invalid(`${makeLabel} families must be an array`);
  const familyNames = new Set<string>();
  const listedModels = new Set<string>();
  for (const [i, family] of ((value ?? []) as unknown[]).entries()) {
    if (!isRecord(family) || !isName(family.name)) invalid(`${makeLabel} family ${i + 1} must have a name`);
    const label = `${makeLabel} family ${JSON.stringify(family.name)}`;
    addUnique(familyNames, family.name, label);
    if (!Array.isArray(family.models) || family.models.length === 0) invalid(`${label} must list at least one member`);
    const sameName = models.get(family.name);
    if (sameName && sameName.family !== family.name) invalid(`${label} shares a name with a model that does not map to it`);

    const memberYears = new Map<number, YearEntry[]>();
    for (const name of family.models as unknown[]) {
      if (!isName(name)) invalid(`${label} has an invalid member name`);
      const memberLabel = `${label} member ${JSON.stringify(name)}`;
      const model = models.get(name);
      if (!model) invalid(`${memberLabel} is not a published model`);
      if (model.family !== family.name) invalid(`${memberLabel} does not map back to this family`);
      addUnique(listedModels, name, memberLabel);
      for (const year of model.years) {
        const members = memberYears.get(year.year);
        if (members) members.push(year);
        else memberYears.set(year.year, [year]);
      }
    }
    for (const year of validateYears(family.years, label)) {
      const yearLabel = `${label} year ${year.year}`;
      const members = memberYears.get(year.year);
      if (!members) invalid(`${yearLabel} has no published members`);
      validateFamilyYear(year, members, yearLabel);
      memberYears.delete(year.year);
    }
    const missingYear = memberYears.keys().next().value;
    if (missingYear !== undefined) invalid(`${label} is missing member year ${missingYear}`);
  }
  for (const [name, model] of models) {
    if (model.family !== undefined && !listedModels.has(name)) {
      invalid(`${makeLabel} model ${JSON.stringify(name)} is not listed in family ${JSON.stringify(model.family)}`);
    }
  }
}

/** Validate model and family data before counting published model-years. */
export function catalogTotals(value: unknown): Totals {
  if (!isRecord(value) || !Array.isArray(value.makes)) invalid('makes must be an array');
  const makes = new Set<string>();
  for (const [i, make] of (value.makes as unknown[]).entries()) {
    if (!isRecord(make) || !isName(make.name)) invalid(`make ${i + 1} must have a name`);
    const makeLabel = `make ${JSON.stringify(make.name)}`;
    addUnique(makes, make.name, makeLabel);
    if (!Array.isArray(make.models) || make.models.length === 0) invalid(`${makeLabel} must have at least one model`);

    const models = new Map<string, ValidatedModel>();
    for (const [j, model] of (make.models as unknown[]).entries()) {
      if (!isRecord(model) || !isName(model.name)) invalid(`${makeLabel} model ${j + 1} must have a name`);
      const label = `${makeLabel} model ${JSON.stringify(model.name)}`;
      if (models.has(model.name)) invalid(`duplicate ${label}`);
      if (model.family !== undefined && !isName(model.family)) invalid(`${label} has an invalid family name`);
      models.set(model.name, { ...(model.family === undefined ? {} : { family: model.family }), years: validateYears(model.years, label) });
    }
    validateFamilies(make.families, models, makeLabel);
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
