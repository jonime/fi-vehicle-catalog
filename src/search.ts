import type { SelectionMode } from './client.ts';

export interface VehicleSearchOptions {
  selection?: SelectionMode;
  limit?: number;
}

export interface VehicleSearchResult {
  make: string;
  model: string;
}

export interface SelectorEntry {
  name: string;
  models: readonly string[];
  families?: readonly string[];
}

const aliases = new Map([
  ['Volkswagen', ['vw']],
  ['Mercedes-Benz', ['mercedes', 'mb']],
]);

function searchKey(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{Nd}]/gu, '');
}

export function createVehicleSearch(
  selector: readonly SelectorEntry[],
  { selection = 'model', limit = 10 }: VehicleSearchOptions = {},
): (query: string) => VehicleSearchResult[] {
  if (!Number.isInteger(limit) || limit <= 0) throw new RangeError('Search limit must be a positive integer.');

  const entries: (VehicleSearchResult & { keys: string[] })[] = [];
  const seen = new Map<string, Set<string>>();
  for (const { name: make, models, families } of selector) {
    const makeKey = searchKey(make);
    const aliasKeys = (aliases.get(make) ?? []).map(searchKey);
    const choices = selection === 'model' ? models : (families ?? models);
    const seenModels = seen.get(make) ?? new Set<string>();
    seen.set(make, seenModels);
    for (const model of choices) {
      if (seenModels.has(model)) continue;
      seenModels.add(model);
      const modelKey = searchKey(model);
      const keys = [modelKey, makeKey + modelKey, ...aliasKeys.map((aliasKey) => aliasKey + modelKey)];
      entries.push({ make, model, keys });
    }
  }

  return (query) => {
    const key = searchKey(query);
    if (!key) return [];
    const exact: VehicleSearchResult[] = [];
    const prefixes: VehicleSearchResult[] = [];
    for (const { make, model, keys } of entries) {
      if (keys.includes(key)) {
        exact.push({ make, model });
        if (exact.length === limit) return exact;
      } else if (prefixes.length < limit && keys.some((candidate) => candidate.startsWith(key))) {
        prefixes.push({ make, model });
      }
    }
    return exact.concat(prefixes.slice(0, limit - exact.length));
  };
}
