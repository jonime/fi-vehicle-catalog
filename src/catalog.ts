import { Readable } from 'node:stream';
import { parse } from 'csv-parse';
import { recoverMercedesVariant } from './mercedes.ts';
import { clean, type Dim } from './plausible.ts';
import type { FamilyEntry, MakeEntry, YearEntry } from './types.ts';

export type { DimStats, YearEntry, ModelEntry, MakeEntry, FamilyEntry } from './types.ts';
import {
  canonicalModel,
  cleanDisplay,
  fixDisplay,
  isAllCaps,
  loadMappings,
  makeKey,
  median,
  modelKey,
  prettify,
  stripModelNoise,
  type Mappings,
} from './normalize.ts';

const CORE_DIMS: Dim[] = ['length', 'width', 'height', 'mass'];
const DIMS: Dim[] = [...CORE_DIMS, 'technicalMaxMass', 'legalMaxMass'];
const COLS: Record<Dim, string> = {
  length: 'ajonKokPituus',
  width: 'ajonLeveys',
  height: 'ajonKorkeus',
  mass: 'omamassa',
  technicalMaxMass: 'teknSuurSallKokmassa',
  legalMaxMass: 'tieliikSuurSallKokmassa',
};
const CLASSES = new Set(['M1', 'M1G']);
// ISO 3833 body types: SA motor caravan, SC ambulance, SD hearse
const EXCLUDED_BODY_TYPES = new Set(['SA', 'SC', 'SD']);

interface Measurements {
  n: number;
  vals: Record<Dim, number[]>;
}

interface FamilyGroups {
  models: Set<string>;
  years: Map<number, Measurements[]>;
}

interface Group {
  make: string;
  modelKey: string;
  year: number;
  n: number;
  rawModels: Map<string, number>;
  vals: Record<Dim, number[]>;
}

export interface BuildOptions {
  mappingsDir: string;
  minVehicles: number;
  minYear: number;
}

export interface Result {
  makes: MakeEntry[];
  unmapped: { make: string; model: string; vehicles: number; allCaps: boolean; key: string; catalogVehicles: number }[];
  stats: Record<string, number>;
}

export async function buildCatalog(csv: Readable, opts: BuildOptions): Promise<Result> {
  const maps = loadMappings(opts.mappingsDir);
  const makeRaw = new Map<string, Map<string, number>>();
  const groups = new Map<string, Group>();
  const stats = { rows: 0, sourcePassengerCars: 0, passenger: 0, noMake: 0, noModel: 0, noYear: 0 };

  const parser = csv.pipe(parse({ delimiter: ';', columns: true, relax_quotes: true, relax_column_count: true, skip_empty_lines: true }));
  for await (const r of parser as AsyncIterable<Record<string, string>>) {
    stats.rows++;
    const vehicleClass = r.ajoneuvoluokka;
    if (vehicleClass === undefined || !CLASSES.has(vehicleClass)) continue;
    stats.sourcePassengerCars++;
    const bodyType = r.korityyppi;
    if (bodyType !== undefined && EXCLUDED_BODY_TYPES.has(bodyType)) continue;
    stats.passenger++;
    const rawMake = r.merkkiSelvakielinen?.trim();
    if (!rawMake) {
      stats.noMake++;
      continue;
    }
    const year = Number.parseInt((r.kayttoonottopvm ?? '').slice(0, 4), 10);
    if (!(year >= opts.minYear)) {
      stats.noYear++;
      continue;
    }
    const mk = makeKey(rawMake);
    const rawModel = r.kaupallinenNimi?.trim();
    const model = rawModel || (maps.makeAliases.get(mk) === 'Mercedes-Benz' ? recoverMercedesVariant(r.mallimerkinta) : undefined);
    if (!model) {
      stats.noModel++;
      continue;
    }

    const counts = makeRaw.get(mk) ?? new Map<string, number>();
    counts.set(rawMake, (counts.get(rawMake) ?? 0) + 1);
    makeRaw.set(mk, counts);

    // Group by make key; canonical make name is resolved after the pass
    const mdl = stripModelNoise(model, rawMake);
    if (!mdl) {
      stats.noModel++;
      continue;
    }
    const id = `${mk}|${mdl}|${year}`;
    let g = groups.get(id);
    if (!g) {
      g = { make: mk, modelKey: mdl, year, n: 0, rawModels: new Map(), vals: emptyVals() };
      groups.set(id, g);
    }
    g.n++;
    // Only observed commercial names contribute to the existing display spelling.
    if (rawModel) g.rawModels.set(rawModel, (g.rawModels.get(rawModel) ?? 0) + 1);
    for (const d of DIMS) {
      const v = clean(d, r[COLS[d]] ?? '');
      if (v !== undefined) g.vals[d].push(v);
    }
  }

  const makeName = (mk: string) => resolveMake(mk, makeRaw.get(mk), maps);
  return finalize(groups, makeName, maps, opts, stats);
}

function emptyVals(): Record<Dim, number[]> {
  return Object.fromEntries(DIMS.map((d) => [d, []])) as unknown as Record<Dim, number[]>;
}

function summarize(year: number, { n, vals }: Measurements): YearEntry {
  const dimensions: YearEntry['dimensions'] = {};
  for (const d of DIMS) {
    const values = vals[d].sort((a, b) => a - b);
    const min = values[0];
    const max = values.at(-1);
    if (min !== undefined && max !== undefined) dimensions[d] = { median: median(values), min, max, n: values.length };
  }
  return { year, vehicles: n, complete: CORE_DIMS.every((d) => dimensions[d]), dimensions };
}

function summarizeFamilyYear(year: number, members: Measurements[]): YearEntry {
  // Pool the individual valid measurements from published groups.
  const pooled = { n: 0, vals: emptyVals() };
  for (const member of members) {
    pooled.n += member.n;
    for (const d of DIMS) for (const v of member.vals[d]) pooled.vals[d].push(v);
  }
  return summarize(year, pooled);
}

const compareNames = (a: string, b: string) => a.localeCompare(b, 'fi', { numeric: true });

function resolveMake(mk: string, raw: Map<string, number> | undefined, maps: Mappings): string {
  const alias = maps.makeAliases.get(mk);
  if (alias) return alias;
  if (!raw) throw new Error(`Missing observed make spellings for ${mk}.`);
  const top = [...raw.entries()].sort((a, b) => b[1] - a[1]);
  const first = top[0];
  if (!first) throw new Error(`Missing observed make spellings for ${mk}.`);
  const mixed = top.find(([s]) => !isAllCaps(s));
  return mixed ? mixed[0] : prettify(first[0]);
}

function finalize(
  groups: Map<string, Group>,
  makeName: (mk: string) => string,
  maps: Mappings,
  opts: BuildOptions,
  stats: Record<string, number>,
): Result {
  // Resolve canonical (make, model key) per group, then pick a display name per canonical key
  const resolved = new Map<string, { make: string; key: string }>();
  const rawByKey = new Map<string, { make: string; key: string; raws: Map<string, number>; vehicles: number }>();
  for (const g of groups.values()) {
    const rid = `${g.make}\t${g.modelKey}`;
    let r = resolved.get(rid);
    if (!r) {
      const make = makeName(g.make);
      r = maps.excludedMakes.has(make) ? { make: '', key: '' } : canonicalModel(maps, make, g.modelKey);
      if (maps.excludedMakes.has(r.make)) r = { make: '', key: '' };
      resolved.set(rid, r);
    }
    if (!r.make || !r.key) continue;
    const k = `${r.make}\t${r.key}`;
    const entry = rawByKey.get(k) ?? { make: r.make, key: r.key, raws: new Map<string, number>(), vehicles: 0 };
    entry.vehicles += g.n;
    for (const [raw, n] of g.rawModels) entry.raws.set(raw, (entry.raws.get(raw) ?? 0) + n);
    rawByKey.set(k, entry);
  }
  const unmapped: Result['unmapped'] = [];
  const display = new Map<string, string>();
  for (const [k, { make, key, raws, vehicles }] of rawByKey) {
    let name = maps.modelOverrides.get(`${make}|${key}`);
    if (!name) {
      const total = [...raws.values()].reduce((a, b) => a + b, 0);
      const best = [...raws.entries()].filter(([s]) => !isAllCaps(s) && modelKey(cleanDisplay(s, make)) === key).sort((a, b) => b[1] - a[1])[0];
      // A mixed-case spelling is only trusted when it is common; rare ones are usually typos
      const trusted = best && best[1] / total >= 0.25 ? cleanDisplay(best[0], make) : undefined;
      name = trusted ?? prettify(key);
      unmapped.push({ make, model: fixDisplay(name), vehicles, allCaps: !trusted, key, catalogVehicles: 0 });
    }
    display.set(k, fixDisplay(name));
  }

  const merged = new Map<string, { make: string; model: string; year: number; n: number; vals: Record<Dim, number[]>; keys: Map<string, number> }>();
  for (const g of groups.values()) {
    const r = resolved.get(`${g.make}\t${g.modelKey}`)!;
    if (!r.make || !r.key) continue;
    const make = r.make;
    const model = display.get(`${make}\t${r.key}`)!;
    const id = `${make}|${model}|${g.year}`;
    const m = merged.get(id) ?? { make, model, year: g.year, n: 0, vals: emptyVals(), keys: new Map<string, number>() };
    m.n += g.n;
    const keyId = `${make}\t${r.key}`;
    m.keys.set(keyId, (m.keys.get(keyId) ?? 0) + g.n);
    for (const d of DIMS) for (const v of g.vals[d]) m.vals[d].push(v);
    merged.set(id, m);
  }

  const byMake = new Map<string, Map<string, YearEntry[]>>();
  const familyGroups = new Map<string, Map<string, FamilyGroups>>();
  let kept = 0;
  const publishedByKey = new Map<string, number>();
  for (const m of merged.values()) {
    if (m.n < opts.minVehicles) continue;
    for (const [key, count] of m.keys) publishedByKey.set(key, (publishedByKey.get(key) ?? 0) + count);
    const models = byMake.get(m.make) ?? new Map<string, YearEntry[]>();
    const years = models.get(m.model) ?? [];
    years.push(summarize(m.year, m));
    models.set(m.model, years);
    byMake.set(m.make, models);

    const family = maps.modelFamilies.get(m.make)?.get(m.model);
    if (family) {
      const byFamily = familyGroups.get(m.make) ?? new Map<string, FamilyGroups>();
      const group = byFamily.get(family) ?? { models: new Set<string>(), years: new Map<number, Measurements[]>() };
      group.models.add(m.model);
      const members = group.years.get(m.year) ?? [];
      members.push(m);
      group.years.set(m.year, members);
      byFamily.set(family, group);
      familyGroups.set(m.make, byFamily);
    }
    kept++;
  }
  const makes: MakeEntry[] = [...byMake.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'fi'))
    .map(([name, models]) => {
      const mapping = maps.modelFamilies.get(name);
      const groups = familyGroups.get(name);
      const familyNames = new Map([...(groups?.keys() ?? [])].map((family) => [modelKey(family), family]));
      const make: MakeEntry = {
        name,
        models: [...models.entries()]
          .sort(([a], [b]) => compareNames(a, b))
          .map(([model, years]) => {
            const family = mapping?.get(model);
            const collision = familyNames.get(modelKey(model));
            if (collision && (collision !== model || collision !== family)) {
              throw new Error(`model-families.csv: ${name} family ${collision} conflicts with published model ${model}`);
            }
            return { name: model, ...(family ? { family } : {}), years: years.sort((a, b) => a.year - b.year) };
          }),
      };
      if (groups) {
        const families: FamilyEntry[] = [...groups.entries()]
          .sort(([a], [b]) => compareNames(a, b))
          .map(([family, group]) => ({
            name: family,
            models: [...group.models].sort(compareNames),
            years: [...group.years.entries()].sort(([a], [b]) => a - b).map(([year, members]) => summarizeFamilyYear(year, members)),
          }));
        make.families = families;
      }
      return make;
    });
  for (const u of unmapped) u.catalogVehicles = publishedByKey.get(`${u.make}\t${u.key}`) ?? 0;
  const keptUnmapped = unmapped.sort((a, b) => b.vehicles - a.vehicles);
  return { makes, unmapped: keptUnmapped, stats: { ...stats, combinationsKept: kept } };
}
