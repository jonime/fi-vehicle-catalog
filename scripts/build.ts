import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { buildCatalog } from '../src/catalog.ts';

const ZIP = '.cache/Ajoneuvorekisteri.zip';
const minVehicles = Number(process.env.MIN_VEHICLES ?? 10);
const minYear = Number(process.env.MIN_YEAR ?? 1950);

// Stream the CSV out of the zip and decode ISO-8859-1 on the fly; no 1 GB temp file
const unzip = spawn('unzip', ['-p', ZIP, '*.csv'], { stdio: ['ignore', 'pipe', 'inherit'] });
const decoded = Readable.from(
  (async function* () {
    const dec = new TextDecoder('iso-8859-1');
    for await (const chunk of unzip.stdout) yield dec.decode(chunk, { stream: true });
  })(),
);

const t0 = Date.now();
const result = await buildCatalog(decoded, { mappingsDir: 'data', minVehicles, minYear });
const source = JSON.parse(readFileSync('.cache/source.json', 'utf8'));

mkdirSync('dist', { recursive: true });
writeFileSync('dist/catalog.json', JSON.stringify({ generatedAt: new Date().toISOString(), source, makes: result.makes }));
const csvEsc = (s: string | number | boolean) => `"${String(s).replace(/"/g, '""')}"`;
writeFileSync(
  'dist/unmapped.csv',
  'make,model,vehicles,allCaps,key,catalogVehicles\n' +
    result.unmapped.map((u) => [u.make, u.model, u.vehicles, u.allCaps, u.key, u.catalogVehicles].map(csvEsc).join(',')).join('\n') +
    '\n',
);
const models = result.makes.reduce((s, m) => s + m.models.length, 0);
console.log(JSON.stringify({ ...result.stats, makes: result.makes.length, models, seconds: (Date.now() - t0) / 1000 }, null, 2));
