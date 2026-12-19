import type { CatalogIndex, MakeEntry, ModelEntry, YearEntry } from './types.ts';

export type * from './types.ts';

export interface CatalogClientOptions {
  /** Base URL (or path) of the published data directory, containing `index.json` and `makes/`. */
  baseUrl: string;
  /** Custom JSON loader, e.g. for Node with local files. Defaults to `fetch`. */
  fetchJson?: (url: string) => Promise<unknown>;
}

export interface CatalogClient {
  index(): Promise<CatalogIndex>;
  makes(): Promise<string[]>;
  models(make: string): Promise<string[]>;
  years(make: string, model: string): Promise<YearEntry[]>;
  /** Returns the entry for one make/model/year, or undefined if not in the catalog. */
  vehicle(make: string, model: string, year: number): Promise<YearEntry | undefined>;
  make(make: string): Promise<MakeEntry | undefined>;
}

const defaultFetchJson = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return res.json();
};

/** Per-make files are loaded lazily and cached, so a shop only downloads the makes its users pick. */
export function createCatalogClient(opts: CatalogClientOptions): CatalogClient {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const load = opts.fetchJson ?? defaultFetchJson;
  let indexP: Promise<CatalogIndex> | undefined;
  const makeCache = new Map<string, Promise<MakeEntry>>();

  const index = () => {
    if (!indexP) {
      indexP = load(`${base}/index.json`) as Promise<CatalogIndex>;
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
      p = load(`${base}/${summary.file}`) as Promise<MakeEntry>;
      p.catch(() => makeCache.delete(name));
      makeCache.set(name, p);
    }
    return p;
  };
  const model = async (mk: string, name: string): Promise<ModelEntry | undefined> => (await make(mk))?.models.find((m) => m.name === name);

  return {
    index,
    make,
    makes: async () => (await index()).makes.map((m) => m.name),
    models: async (mk) => (await make(mk))?.models.map((m) => m.name) ?? [],
    years: async (mk, name) => (await model(mk, name))?.years ?? [],
    vehicle: async (mk, name, year) => (await model(mk, name))?.years.find((y) => y.year === year),
  };
}
