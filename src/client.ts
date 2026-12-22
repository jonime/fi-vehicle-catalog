import type { CatalogIndex, FamilyEntry, MakeEntry, ModelEntry, YearEntry } from './types.ts';

export type SelectionMode = 'model' | 'family' | 'hybrid';

export interface CatalogClientOptions {
  selection?: SelectionMode;
}

export interface CatalogClient {
  index(): Promise<CatalogIndex>;
  makes(): Promise<string[]>;
  models(make: string): Promise<string[]>;
  years(make: string, model: string): Promise<YearEntry[]>;
  /** Returns model or family statistics according to the selection mode. */
  vehicle(make: string, model: string, year: number): Promise<YearEntry | undefined>;
  families(make: string): Promise<string[]>;
  variants(make: string, family: string, year?: number): Promise<string[]>;
  variant(make: string, model: string, year: number): Promise<YearEntry | undefined>;
  make(make: string): Promise<MakeEntry | undefined>;
}

export function familyNames(entry: MakeEntry): string[] {
  const names = new Set(entry.families?.map((family) => family.name));
  for (const model of entry.models) if (!model.family) names.add(model.name);
  return [...names].sort((a, b) => a.localeCompare(b, 'fi', { numeric: true }));
}

/** Per-make files are loaded lazily and cached, so a shop only downloads the makes its users pick. */
export function createClient(load: (file: string) => Promise<unknown>, { selection = 'model' }: CatalogClientOptions = {}): CatalogClient {
  let indexP: Promise<CatalogIndex> | undefined;
  const makeCache = new Map<string, Promise<MakeEntry>>();

  const index = () => {
    if (!indexP) {
      indexP = load('index.json') as Promise<CatalogIndex>;
      indexP.catch(() => {
        indexP = undefined;
      });
    }
    return indexP;
  };

  const make = async (name: string): Promise<MakeEntry | undefined> => {
    const summary = (await index()).makes.find((m) => m.name === name);
    if (!summary) return undefined;
    let p = makeCache.get(name);
    if (!p) {
      p = load(summary.file) as Promise<MakeEntry>;
      p.catch(() => makeCache.delete(name));
      makeCache.set(name, p);
    }
    return p;
  };
  const model = async (mk: string, name: string): Promise<ModelEntry | undefined> => (await make(mk))?.models.find((m) => m.name === name);

  const family = (entry: MakeEntry, name: string): FamilyEntry | undefined => entry.families?.find((f) => f.name === name);
  const familyYears = (entry: MakeEntry, name: string): YearEntry[] =>
    family(entry, name)?.years ?? entry.models.find((m) => !m.family && m.name === name)?.years ?? [];
  const families = async (mk: string) => {
    const entry = await make(mk);
    return entry ? familyNames(entry) : [];
  };
  const years = async (mk: string, name: string) => {
    if (selection === 'model') return (await model(mk, name))?.years ?? [];
    const entry = await make(mk);
    return entry ? familyYears(entry, name) : [];
  };

  return {
    index,
    make,
    makes: async () => (await index()).makes.map((m) => m.name),
    models: selection === 'model' ? async (mk) => (await make(mk))?.models.map((m) => m.name) ?? [] : families,
    years,
    vehicle: async (mk, name, year) => (await years(mk, name)).find((y) => y.year === year),
    families,
    variants: async (mk, name, year) => {
      const entry = await make(mk);
      if (!entry) return [];
      const mappedFamily = family(entry, name);
      const members = new Set(mappedFamily?.models ?? [name]);
      return entry.models
        .filter((m) => members.has(m.name) && (mappedFamily || !m.family) && (year === undefined || m.years.some((y) => y.year === year)))
        .map((m) => m.name);
    },
    variant: async (mk, name, year) => (await model(mk, name))?.years.find((y) => y.year === year),
  };
}
