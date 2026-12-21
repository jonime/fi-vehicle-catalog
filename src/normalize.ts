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
  modelFamilies: Map<string, Map<string, string>>;
}

const stripAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');

/** Key for grouping make spellings: no accents, upper case, only A-Z0-9. */
export const makeKey = (s: string) =>
  stripAccents(s)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

/** Key for grouping model spellings: no accents, upper case, single spaces. */
export const modelKey = (s: string) => stripAccents(s).toUpperCase().replace(/\s+/g, ' ').trim();

export const isAllCaps = (s: string) => s === s.toUpperCase() && /[A-Z]{2}/.test(s);

type CsvFile = { name: string; text: string };
type CsvRow = { line: number; fields: string[] };

/** Parse mapping files without losing their header, line numbers or significant rule whitespace. */
function parseCsv(file: CsvFile, header: string[]): CsvRow[] {
  const lines = file.text.split(/\r?\n/);
  const fail = (line: number, message: string): never => {
    throw new Error(`${file.name}:${line}: ${message}`);
  };
  if (lines[0] !== header.join(',')) fail(1, `expected header ${header.join(',')}`);
  const rows: CsvRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i] && i === lines.length - 1) continue;
    const fields = lines[i].split(',');
    if (fields.length !== header.length) fail(i + 1, `expected ${header.length} fields`);
    if (lines[i].includes('"')) fail(i + 1, 'quotes are not allowed');
    fields.forEach((value, j) => {
      const ruleText = file.name.endsWith('model-rules.csv') && (j === 1 || j === 2);
      if (!ruleText && value !== value.trim()) fail(i + 1, `field ${header[j]} must be trimmed`);
      if (!value && !(file.name.endsWith('model-rules.csv') && (j === 2 || j === 3))) fail(i + 1, `field ${header[j]} must not be empty`);
    });
    rows.push({ line: i + 1, fields });
  }
  return rows;
}

/** Validate and load mapping files. The same parser is used by tests and the build. */
export function parseMappings(files: Record<string, string>): Mappings {
  const rows = (name: string, header: string[]) => parseCsv({ name, text: files[name] }, header);
  const aliases = rows('make-aliases.csv', ['key', 'make']);
  const overrides = rows('model-overrides.csv', ['make', 'key', 'model']);
  const excluded = rows('excluded-makes.csv', ['make', 'reason']);
  const rules = rows('model-rules.csv', ['make', 'pattern', 'replacement', 'targetMake']);
  const familyFile = 'model-families.csv';
  const families = rows(familyFile, ['make', 'model', 'family']);
  const fail = (file: string, row: CsvRow, message: string): never => {
    throw new Error(`${file}:${row.line}: ${message}`);
  };
  const excludedMakes = new Set<string>();
  for (const row of excluded) {
    const [make] = row.fields;
    if (excludedMakes.has(make)) fail('excluded-makes.csv', row, 'duplicate make');
    excludedMakes.add(make);
  }
  const makeAliases = new Map<string, string>();
  for (const row of aliases) {
    const [key, make] = row.fields;
    if (!key || makeKey(key) !== key) fail('make-aliases.csv', row, 'invalid make key');
    if (makeAliases.has(key)) fail('make-aliases.csv', row, 'duplicate alias key');
    if (excludedMakes.has(make)) fail('make-aliases.csv', row, 'excluded alias target');
    makeAliases.set(key, make);
  }
  const checkMake = (file: string, row: CsvRow, make: string) => {
    if (excludedMakes.has(make)) fail(file, row, 'excluded make');
    const alias = makeAliases.get(makeKey(make));
    if (alias && alias !== make) fail(file, row, `make conflicts with alias ${alias}`);
  };
  for (const row of aliases) checkMake('make-aliases.csv', row, row.fields[1]);
  const modelOverrides = new Map<string, string>();
  for (const row of overrides) {
    const [make, key, model] = row.fields;
    checkMake('model-overrides.csv', row, make);
    if (modelKey(key) !== key) fail('model-overrides.csv', row, 'invalid model key');
    const id = `${make}|${key}`;
    if (modelOverrides.has(id)) fail('model-overrides.csv', row, 'duplicate override');
    modelOverrides.set(id, model);
  }
  const modelRules = new Map<string, ModelRule[]>();
  for (const row of rules) {
    const [make, pattern, replacement, targetMake] = row.fields;
    checkMake('model-rules.csv', row, make);
    if (targetMake) checkMake('model-rules.csv', row, targetMake);
    let re: RegExp;
    try {
      re = new RegExp(pattern, 'g');
    } catch {
      fail('model-rules.csv', row, 'invalid regular expression');
    }
    const list = modelRules.get(make) ?? [];
    list.push({ re: re!, replacement, targetMake: targetMake || undefined });
    modelRules.set(make, list);
  }
  const modelFamilies = new Map<string, Map<string, string>>();
  const modelNames = new Map<string, CsvRow>();
  const familyNames = new Map<string, string>();
  for (const row of families) {
    const [make, model, family] = row.fields;
    checkMake(familyFile, row, make);
    const modelId = `${make}|${modelKey(model)}`;
    const familyId = `${make}|${modelKey(family)}`;
    if (modelNames.has(modelId)) fail(familyFile, row, 'duplicate or conflicting model mapping');
    const previous = familyNames.get(familyId);
    if (previous && previous !== family) fail(familyFile, row, `family spelling conflicts with ${previous}`);
    modelNames.set(modelId, row);
    familyNames.set(familyId, family);
    const models = modelFamilies.get(make) ?? new Map<string, string>();
    models.set(model, family);
    modelFamilies.set(make, models);
  }
  for (const [id, row] of modelNames) {
    const family = familyNames.get(id);
    if (family && (row.fields[1] !== family || row.fields[2] !== family)) {
      fail(familyFile, row, `model name conflicts with family ${family}`);
    }
  }
  return { makeAliases, modelOverrides, excludedMakes, modelRules, modelFamilies };
}

export function loadMappings(dir: string): Mappings {
  const names = ['make-aliases.csv', 'model-overrides.csv', 'excluded-makes.csv', 'model-rules.csv', 'model-families.csv'];
  return parseMappings(Object.fromEntries(names.map((name) => [name, readFileSync(`${dir}/${name}`, 'utf8')])));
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
  let m = model
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^\d[A-Za-z] /, '');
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
