import { readFileSync } from 'node:fs';

export interface Mappings {
  excludedMakes: Set<string>;
  makeAliases: Map<string, string>;
  modelOverrides: Map<string, string>;
}

const stripAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');

/** Key for grouping make spellings: no accents, upper case, only A-Z0-9. */
export const makeKey = (s: string) => stripAccents(s).toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Key for grouping model spellings: no accents, upper case, single spaces. */
export const modelKey = (s: string) => stripAccents(s).toUpperCase().replace(/\s+/g, ' ').trim();

export const isAllCaps = (s: string) => s === s.toUpperCase() && /[A-Z]{2}/.test(s);

function readCsv(path: string): string[][] {
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .map((l) => l.split(','));
}

export function loadMappings(dir: string): Mappings {
  const makeAliases = new Map<string, string>();
  for (const [key, make] of readCsv(`${dir}/make-aliases.csv`)) makeAliases.set(key, make);
  const modelOverrides = new Map<string, string>();
  for (const [make, key, model] of readCsv(`${dir}/model-overrides.csv`)) {
    modelOverrides.set(`${make}|${modelKey(key)}`, model);
  }
  const excludedMakes = new Set(readCsv(`${dir}/excluded-makes.csv`).map(([make]) => make));
  return { makeAliases, modelOverrides, excludedMakes };
}

/** Removes the make prefix ("TOYOTA COROLLA") and legacy "4D " style prefixes. */
export function stripModelNoise(model: string, make: string): string {
  let m = modelKey(model).replace(/^\d[A-Z] /, '');
  const mk = modelKey(make);
  if (m.startsWith(mk + ' ')) m = m.slice(mk.length + 1);
  if (m.startsWith('VW ')) m = m.slice(3);
  return m;
}

/** Like stripModelNoise but keeps the original letter case, for display. */
export function cleanDisplay(model: string, make: string): string {
  let m = model.trim().replace(/\s+/g, ' ').replace(/^\d[A-Za-z] /, '');
  const re = new RegExp(`^(${make.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|VW) `, 'i');
  return m.replace(re, '');
}

/** Title-cases an all-caps token, keeping short words and anything with digits upper case (GTI, RAV4). */
export function prettify(key: string): string {
  return key
    .split(' ')
    .map((w) =>
      w
        .split('-')
        .map((p) => (p.length <= 3 || /\d/.test(p) ? p : p[0] + p.slice(1).toLowerCase()))
        .join('-'),
    )
    .join(' ');
}

export function median(sorted: number[]): number {
  const n = sorted.length;
  return n % 2 ? sorted[(n - 1) / 2] : Math.round((sorted[n / 2 - 1] + sorted[n / 2]) / 2);
}
