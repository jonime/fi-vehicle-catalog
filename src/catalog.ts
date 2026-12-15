import { Readable } from 'node:stream';
import { parse } from 'csv-parse';
import { clean, type Dim } from './plausible.ts';
import {
  cleanDisplay, familyOf, isAllCaps, loadMappings, makeKey, median, modelKey, prettify, stripModelNoise, type Mappings,
} from './normalize.ts';

const DIMS: Dim[] = ['length', 'width', 'height', 'mass'];
const COLS: Record<Dim, string> = { length: 'ajonKokPituus', width: 'ajonLeveys', height: 'ajonKorkeus', mass: 'omamassa' };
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

export interface DimStats { median: number; min: number; max: number; n: number }
export interface YearEntry { year: number; vehicles: number; complete: boolean; dimensions: Partial<Record<Dim, DimStats>> }
export interface ModelEntry { name: string; years: YearEntry[] }
export interface MakeEntry { name: string; models: ModelEntry[] }
export interface Result { makes: MakeEntry[]; unmapped: { make: string; model: string; vehicles: number; allCaps: boolean }[]; stats: Record<string, number> }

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
    if (!rawMake) { stats.noMake++; continue; }
    const year = Number.parseInt((r.kayttoonottopvm ?? '').slice(0, 4), 10);
    if (!(year >= opts.minYear)) { stats.noYear++; continue; }
    const rawModel = r.kaupallinenNimi?.trim();
    if (!rawModel) { stats.noModel++; continue; }

    const mk = makeKey(rawMake);
    const counts = makeRaw.get(mk) ?? new Map<string, number>();
    counts.set(rawMake, (counts.get(rawMake) ?? 0) + 1);
    makeRaw.set(mk, counts);

    // Group by make key; canonical make name is resolved after the pass
    const mdl = stripModelNoise(rawModel, rawMake);
    if (!mdl) { stats.noModel++; continue; }
    const id = `${mk}|${mdl}|${year}`;
    let g = groups.get(id);
    if (!g) {
      g = { make: mk, modelKey: mdl, year, n: 0, rawModels: new Map(), vals: { length: [], width: [], height: [], mass: [] } };
      groups.set(id, g);
    }
    g.n++;
    g.rawModels.set(rawModel, (g.rawModels.get(rawModel) ?? 0) + 1);
    for (const d of DIMS) {
      const v = clean(d, r[COLS[d]] ?? '');
      if (v !== undefined) g.vals[d].push(v);
    }
  }

  const makeName = (mk: string) => resolveMake(mk, makeRaw.get(mk)!, maps);
  return finalize(groups, makeName, maps, opts, stats);
}

function resolveMake(mk: string, raw: Map<string, number>, maps: Mappings): string {
  const alias = maps.makeAliases.get(mk);
  if (alias) return alias;
  const top = [...raw.entries()].sort((a, b) => b[1] - a[1]);
  const mixed = top.find(([s]) => !isAllCaps(s));
  return mixed ? mixed[0] : prettify(top[0][0]);
}

function finalize(
  groups: Map<string, Group>, makeName: (mk: string) => string, maps: Mappings, opts: BuildOptions, stats: Record<string, number>,
): Result {
  // Resolve display model per (make, modelKey) and merge keys that map to the same model
  const display = new Map<string, string>();
  const rawByKey = new Map<string, Map<string, number>>();
  for (const g of groups.values()) {
    const k = `${g.make}|${g.modelKey}`;
    const m = rawByKey.get(k) ?? new Map<string, number>();
    for (const [raw, n] of g.rawModels) m.set(raw, (m.get(raw) ?? 0) + n);
    rawByKey.set(k, m);
  }
  const unmapped: Result['unmapped'] = [];
  for (const [k, raws] of rawByKey) {
    const [mk, key] = k.split('|');
    const make = makeName(mk);
    if (maps.excludedMakes.has(make)) continue;
    const family = familyOf(make, key);
    const override = maps.modelOverrides.get(`${make}|${key}`);
    let name = family ?? override;
    if (!name) {
      const best = [...raws.entries()].filter(([s]) => !isAllCaps(s)).sort((a, b) => b[1] - a[1])[0];
      const total = [...raws.values()].reduce((a, b) => a + b, 0);
      // A mixed-case spelling is only trusted when it is common; rare ones are usually typos
      const trusted = best && best[1] / total >= 0.25 ? cleanDisplay(best[0], make) : undefined;
      name = trusted && modelKey(trusted) === key ? trusted : prettify(key);
      if (total >= opts.minVehicles) unmapped.push({ make, model: name, vehicles: total, allCaps: !trusted });
    }
    display.set(k, name);
  }

  const merged = new Map<string, { make: string; model: string; year: number; n: number; vals: Record<Dim, number[]> }>();
  for (const g of groups.values()) {
    const make = makeName(g.make);
    if (maps.excludedMakes.has(make)) continue;
    const model = display.get(`${g.make}|${g.modelKey}`)!;
    const id = `${make}|${model}|${g.year}`;
    const m = merged.get(id) ?? { make, model, year: g.year, n: 0, vals: { length: [], width: [], height: [], mass: [] } };
    m.n += g.n;
    for (const d of DIMS) for (const v of g.vals[d]) m.vals[d].push(v);
    merged.set(id, m);
  }

  const byMake = new Map<string, Map<string, YearEntry[]>>();
  let kept = 0;
  for (const m of merged.values()) {
    if (m.n < opts.minVehicles) continue;
    const dimensions: YearEntry['dimensions'] = {};
    for (const d of DIMS) {
      const v = m.vals[d].sort((a, b) => a - b);
      if (v.length) dimensions[d] = { median: median(v), min: v[0], max: v[v.length - 1], n: v.length };
    }
    const models = byMake.get(m.make) ?? new Map<string, YearEntry[]>();
    const years = models.get(m.model) ?? [];
    years.push({ year: m.year, vehicles: m.n, complete: DIMS.every((d) => dimensions[d]), dimensions });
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
  const uniq = new Map<string, Result['unmapped'][number]>();
  for (const u of unmapped) {
    const k = `${u.make}|${u.model}`;
    const prev = uniq.get(k);
    uniq.set(k, prev ? { ...prev, vehicles: prev.vehicles + u.vehicles, allCaps: prev.allCaps && u.allCaps } : u);
  }
  unmapped.length = 0;
  unmapped.push(...[...uniq.values()].sort((a, b) => b.vehicles - a.vehicles));
  return { makes, unmapped, stats: { ...stats, combinationsKept: kept } };
}
