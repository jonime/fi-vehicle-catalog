import { Readable } from 'node:stream';
import { parse } from 'csv-parse';
import { recoverMercedesVariant } from './mercedes.ts';
import { clean, type Dim } from './plausible.ts';
import type { MakeEntry, YearEntry } from './types.ts';

export type { DimStats, YearEntry, ModelEntry, MakeEntry } from './types.ts';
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
  const stats = { rows: 0, passenger: 0, noMake: 0, noModel: 0, noYear: 0 };

  const parser = csv.pipe(parse({ delimiter: ';', columns: true, relax_quotes: true, relax_column_count: true, skip_empty_lines: true }));
  for await (const r of parser as AsyncIterable<Record<string, string>>) {
    stats.rows++;
    if (!CLASSES.has(r.ajoneuvoluokka)) continue;
    if (EXCLUDED_BODY_TYPES.has(r.korityyppi)) continue;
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

  const makeName = (mk: string) => resolveMake(mk, makeRaw.get(mk)!, maps);
  return finalize(groups, makeName, maps, opts, stats);
}

function emptyVals(): Record<Dim, number[]> {
  return Object.fromEntries(DIMS.map((d) => [d, []])) as unknown as Record<Dim, number[]>;
}

function resolveMake(mk: string, raw: Map<string, number>, maps: Mappings): string {
  const alias = maps.makeAliases.get(mk);
  if (alias) return alias;
  const top = [...raw.entries()].sort((a, b) => b[1] - a[1]);
  const mixed = top.find(([s]) => !isAllCaps(s));
  return mixed ? mixed[0] : prettify(top[0][0]);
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
  let kept = 0;
  const publishedByKey = new Map<string, number>();
  for (const m of merged.values()) {
    if (m.n < opts.minVehicles) continue;
    for (const [key, count] of m.keys) publishedByKey.set(key, (publishedByKey.get(key) ?? 0) + count);
    const dimensions: YearEntry['dimensions'] = {};
    for (const d of DIMS) {
      const v = m.vals[d].sort((a, b) => a - b);
      if (v.length) dimensions[d] = { median: median(v), min: v[0], max: v[v.length - 1], n: v.length };
    }
    const models = byMake.get(m.make) ?? new Map<string, YearEntry[]>();
    const years = models.get(m.model) ?? [];
    years.push({ year: m.year, vehicles: m.n, complete: CORE_DIMS.every((d) => dimensions[d]), dimensions });
    models.set(m.model, years);
    byMake.set(m.make, models);
    kept++;
  }
  const makes: MakeEntry[] = [...byMake.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'fi'))
    .map(([name, models]) => ({
      name,
      models: [...models.entries()]
        .sort((a, b) => a[0].localeCompare(b[0], 'fi', { numeric: true }))
        .map(([mn, years]) => ({ name: mn, years: years.sort((a, b) => a.year - b.year) })),
    }));
  for (const u of unmapped) u.catalogVehicles = publishedByKey.get(`${u.make}\t${u.key}`) ?? 0;
  const keptUnmapped = unmapped.sort((a, b) => b.vehicles - a.vehicles);
  return { makes, unmapped: keptUnmapped, stats: { ...stats, combinationsKept: kept } };
}
