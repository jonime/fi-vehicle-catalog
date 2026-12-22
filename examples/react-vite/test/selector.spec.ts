import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Manifest } from 'vite';

const selector: { name: string; models: string[]; families?: string[] }[] = JSON.parse(
  readFileSync(new URL(import.meta.resolve('fi-vehicle-catalog/data/selector.json')), 'utf8'),
);
const output = new URL('../dist/selector/', import.meta.url);

test('emits only the selector entry and switches makes and modes without further requests', async ({ page }) => {
  const manifest: Manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', output), 'utf8'));
  expect(Object.keys(manifest)).toEqual(['index.html']);
  const script = manifest['index.html'].file;
  const files = readdirSync(output, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
  expect(files).toEqual(['index.html', 'manifest.json', script.split('/').at(-1)].sort());

  const grouped = selector.find(({ families }) => families?.length);
  const standalone = selector.find(({ families }) => !families);
  if (!grouped?.families || !standalone) throw new Error('Expected makes with and without separate family choices');

  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/shop/selector/');
  const initialRequests = ['http://127.0.0.1:4173/shop/selector/', 'http://127.0.0.1:4173/shop/selector/' + script];
  expect(requests).toEqual(initialRequests);

  const make = page.getByLabel('Make', { exact: true });
  const mode = page.getByLabel('Selection', { exact: true });
  const model = page.getByLabel('Model', { exact: true });
  const options = model.locator('option');
  await make.selectOption(grouped.name);
  await expect(options).toHaveText(['Choose a model', ...grouped.models]);
  await model.selectOption(grouped.models[0]);
  for (const selection of ['family', 'hybrid']) {
    await mode.selectOption(selection);
    await expect(model).toHaveValue('');
    await expect(options).toHaveText(['Choose a model', ...grouped.families]);
    await model.selectOption(grouped.families[0]);
  }
  await make.selectOption(standalone.name);
  await expect(model).toHaveValue('');
  await expect(options).toHaveText(['Choose a model', ...standalone.models]);
  expect(requests).toEqual(initialRequests);
});
