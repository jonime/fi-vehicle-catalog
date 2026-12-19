import { cp, rm } from 'node:fs/promises';

const source = new URL('.', import.meta.resolve('fi-vehicle-catalog/data/index.json'));
const target = new URL('../public/vehicle-data/', import.meta.url);

await rm(target, { recursive: true, force: true });
await cp(source, target, { recursive: true });
