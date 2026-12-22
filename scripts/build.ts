import { spawn } from 'node:child_process';
import { existsSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { buildCatalog } from '../src/catalog.ts';
import { archive, metadata, marker, catalogBuildSettings, fingerprint, upToDate } from './build-info.ts';

const { minVehicles, minYear } = catalogBuildSettings();

if (!existsSync(archive) || !existsSync(metadata)) {
  console.error('Missing cached Traficom input. Run npm run download first.');
  process.exit(1);
}
const digest = await fingerprint('.', minYear, minVehicles);
if (process.argv.includes('--if-stale') && upToDate('.', digest)) {
  console.log('Catalog is up to date.');
  process.exit(0);
}
rmSync(marker, { force: true });

// Stream the CSV out of the zip and decode ISO-8859-1 on the fly; no 1 GB temp file
const unzip = spawn('unzip', ['-p', archive, '*.csv'], { stdio: ['ignore', 'pipe', 'inherit'] });
const completed = new Promise<number | null>((resolve) => {
  unzip.on('error', () => resolve(null));
  unzip.on('close', resolve);
});
const decoded = Readable.from(
  (async function* () {
    const dec = new TextDecoder('iso-8859-1');
    for await (const chunk of unzip.stdout) yield dec.decode(chunk, { stream: true });
  })(),
);

const t0 = Date.now();
const result = await buildCatalog(decoded, { mappingsDir: 'data', minVehicles, minYear });
if ((await completed) !== 0) throw new Error('Failed to extract Traficom archive');
const { url, lastModified, size } = JSON.parse(readFileSync(metadata, 'utf8'));
const source = { url, lastModified, size };

mkdirSync('dist', { recursive: true });
writeFileSync('dist/catalog.json', JSON.stringify({ generatedAt: new Date().toISOString(), source, makes: result.makes }));
const csvEsc = (s: string | number | boolean) => `"${String(s).replace(/"/g, '""')}"`;
writeFileSync(
  'dist/unmapped.csv',
  'make,model,vehicles,allCaps,key,catalogVehicles\n' +
    result.unmapped.map((u) => [u.make, u.model, u.vehicles, u.allCaps, u.key, u.catalogVehicles].map(csvEsc).join(',')).join('\n') +
    '\n',
);
writeFileSync(marker, JSON.stringify({ fingerprint: digest, sourcePassengerCars: result.stats.sourcePassengerCars }) + '\n');
const models = result.makes.reduce((s, m) => s + m.models.length, 0);
console.log(JSON.stringify({ ...result.stats, makes: result.makes.length, models, seconds: (Date.now() - t0) / 1000 }, null, 2));
