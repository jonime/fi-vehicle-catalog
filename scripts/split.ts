import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { familyNames } from '../src/client.ts';
import type { Catalog, CatalogIndex } from '../src/types.ts';

/** Writes the catalog index, per-make data and compact selector to dist/data. */
const catalog: Catalog = JSON.parse(readFileSync('dist/catalog.json', 'utf8'));
const OUT = 'dist/data';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/makes`, { recursive: true });

const used = new Set<string>();
const slug = (name: string) => {
  const base =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'make';
  let s = base;
  for (let i = 2; used.has(s); i++) s = `${base}-${i}`;
  used.add(s);
  return s;
};

const index: CatalogIndex = {
  generatedAt: catalog.generatedAt,
  source: catalog.source,
  makes: catalog.makes.map((m) => {
    const file = `makes/${slug(m.name)}.json`;
    writeFileSync(`${OUT}/${file}`, JSON.stringify(m));
    const vehicles = m.models.reduce((s, mo) => s + mo.years.reduce((t, y) => t + y.vehicles, 0), 0);
    return { name: m.name, file, models: m.models.length, vehicles };
  }),
};
writeFileSync(`${OUT}/index.json`, JSON.stringify(index));
const selector = catalog.makes.map((make) => {
  const models = make.models.map(({ name }) => name);
  const families = familyNames(make);
  const sameChoices = models.length === families.length && models.every((model, index) => model === families[index]);
  return sameChoices ? { name: make.name, models } : { name: make.name, models, families };
});
writeFileSync(`${OUT}/selector.json`, JSON.stringify(selector));
console.log(`Wrote ${index.makes.length} make files to ${OUT}`);
