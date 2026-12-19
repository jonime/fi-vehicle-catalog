import { readFileSync } from 'node:fs';
import { catalogTotals, checkSanity } from '../src/sanity.ts';

try {
  let content: string;
  try {
    content = readFileSync('dist/catalog.json', 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      throw new Error('Missing dist/catalog.json; run pnpm run download && pnpm run build first.');
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('Invalid catalog: dist/catalog.json is not valid JSON.');
  }
  const checks = checkSanity(catalogTotals(parsed));
  for (const { key, actual, limit, passed } of checks) {
    const format = (n: number | null) => (n === null ? 'unavailable' : key === 'completeVehicleShare' ? `${(n * 100).toFixed(2)}%` : String(n));
    console.log(`${passed ? 'PASS' : 'FAIL'} ${key}: ${format(actual)} (minimum ${format(limit)})`);
  }
  if (checks.some((check) => !check.passed)) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
