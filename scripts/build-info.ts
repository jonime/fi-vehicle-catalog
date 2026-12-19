import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const marker = 'dist/build-info.json';
export const archive = '.cache/Ajoneuvorekisteri.zip';
export const metadata = '.cache/source.json';

export function catalogBuildSettings() {
  return {
    minVehicles: Number(process.env.MIN_VEHICLES ?? 10),
    minYear: Number(process.env.MIN_YEAR ?? 1950),
  };
}

export async function fingerprint(root: string, minYear: number, minVehicles: number) {
  const files = [
    'scripts/build.ts',
    'scripts/build-info.ts',
    'src/catalog.ts',
    'src/mercedes.ts',
    'src/normalize.ts',
    'src/plausible.ts',
    'src/types.ts',
    ...readdirSync(join(root, 'data'))
      .filter((name) => name.endsWith('.csv'))
      .sort()
      .map((name) => 'data/' + name),
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    metadata,
    archive,
  ];
  const hash = createHash('sha256').update(JSON.stringify([String(minYear), String(minVehicles)]));
  for (const file of files) {
    const content = createHash('sha256');
    for await (const chunk of createReadStream(join(root, file))) content.update(chunk);
    hash.update(JSON.stringify([file, content.digest('hex')]));
  }
  return hash.digest('hex');
}

export function upToDate(root: string, expected: string) {
  if (!['dist/catalog.json', 'dist/unmapped.csv', marker].every((file) => existsSync(join(root, file)))) return false;
  try {
    return JSON.parse(readFileSync(join(root, marker), 'utf8'))?.fingerprint === expected;
  } catch {
    return false;
  }
}
