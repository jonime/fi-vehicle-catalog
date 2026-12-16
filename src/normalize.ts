import { readFileSync } from 'node:fs';

export interface ModelRule {
  re: RegExp;
  replacement: string;
  /** Moves matching vehicles to another canonical make. */
  targetMake?: string;
}

export interface Mappings {
  excludedMakes: Set<string>;
  makeAliases: Map<string, string>;
  modelOverrides: Map<string, string>;
  /** Canonical make -> ordered rules that rewrite the model key. */
  modelRules: Map<string, ModelRule[]>;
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
  const modelRules = new Map<string, ModelRule[]>();
  for (const [make, pattern, replacement = '', targetMake] of readCsv(`${dir}/model-rules.csv`)) {
    const rules = modelRules.get(make) ?? [];
    rules.push({ re: new RegExp(pattern, 'g'), replacement, targetMake: targetMake || undefined });
    modelRules.set(make, rules);
  }
  return { makeAliases, modelOverrides, excludedMakes, modelRules };
}

/**
 * Rewrites a model key into its canonical form: strips the canonical make prefix, then applies the
 * make's rules in file order (each rule rewrites the result of the previous one).
 */
export function canonicalModel(maps: Mappings, make: string, key: string): { make: string; key: string } {
  const prefix = modelKey(make) + ' ';
  if (key.startsWith(prefix)) key = key.slice(prefix.length);
  let target = make;
  for (const rule of maps.modelRules.get(make) ?? []) {
    rule.re.lastIndex = 0;
    if (!rule.re.test(key)) continue;
    if (rule.targetMake) target = rule.targetMake;
    rule.re.lastIndex = 0;
    key = modelKey(key.replace(rule.re, rule.replacement));
  }
  return { make: target, key };
}

const DISPLAY_FIXES: [RegExp, string | ((...m: string[]) => string)][] = [
  [/xdrive/gi, 'xDrive'],
  [/sdrive/gi, 'sDrive'],
  [/edrive/gi, 'eDrive'],
  [/iperformance/gi, 'iPerformance'],
  [/\b4matic\b/gi, '4MATIC'],
  [/\be-tron\b/gi, 'e-tron'],
  [/all-terrain/gi, 'All-Terrain'],
  [/(Drive\d+|\d\.\d)([A-Z]+)\b/g, (_m, a, b) => a + b.toLowerCase()],
  [/^I(\d{1,2})(?= |$)/, 'i$1'],
  [/^IX(\d{2})\b/, 'ix$1'],
];

/** Fixes brand-specific casing that generic title-casing cannot know. */
export const fixDisplay = (name: string) => DISPLAY_FIXES.reduce((n, [re, to]) => n.replace(re, to as string), name);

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
