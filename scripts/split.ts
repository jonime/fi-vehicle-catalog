import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Catalog, CatalogIndex } from '../src/types.ts';

/** Splits dist/catalog.json into dist/data/index.json + dist/data/makes/<slug>.json */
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
console.log(`Wrote ${index.makes.length} make files to ${OUT}`);
