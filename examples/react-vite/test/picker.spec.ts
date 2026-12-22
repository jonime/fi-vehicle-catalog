import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Manifest } from 'vite';
import type { CatalogIndex, MakeEntry } from 'fi-vehicle-catalog';

const assets = new URL('.', import.meta.resolve('fi-vehicle-catalog/data/index.json'));
const index: CatalogIndex = JSON.parse(readFileSync(new URL('index.json', assets), 'utf8'));
const [first, second] = index.makes;
const make: MakeEntry = JSON.parse(readFileSync(new URL(first.file, assets), 'utf8'));
const model = make.models.find(({ years }) => years.some(({ dimensions }) => dimensions.length));
const entry = model?.years.find(({ dimensions }) => dimensions.length);
if (!model || !entry?.dimensions.length || !second) throw new Error('Expected at least two makes and a published length');

const manifest: Manifest = JSON.parse(readFileSync(new URL('../dist/.vite/manifest.json', import.meta.url), 'utf8'));
const catalogChunks = new Map(
  Object.entries(manifest).flatMap(([source, chunk]) => {
    const file = source.match(/(?:^|\/)node_modules\/.*?\/data\/(index\.json|makes\/[^/]+\.json)$/)?.[1];
    return file ? [[file, `/shop/${chunk.file}`] as const] : [];
  }),
);
function chunkPath(file: string) {
  const path = catalogChunks.get(file);
  if (!path) throw new Error(`Missing production chunk for ${file}`);
  return path;
}
const indexPath = chunkPath('index.json');
const makePath = chunkPath(first.file);
const secondPath = chunkPath(second.file);

test('loads installed catalog data in the Vite dev server', async ({ page }) => {
  await page.goto('http://127.0.0.1:4174/');
  await page.getByLabel('Make', { exact: true }).selectOption(first.name);
  await page.getByLabel('Model', { exact: true }).selectOption(model.name);
  await page.getByLabel('First-use year', { exact: true }).selectOption(String(entry.year));
  await expect(page.getByText(`${entry.dimensions.length!.median} mm`, { exact: true }).first()).toBeVisible();
});

test('loads only the index and selected makes, then resets dependent selections', async ({ page }) => {
  const requests: string[] = [];
  const chunkPaths = new Set<string>(catalogChunks.values());
  const externalRequests: string[] = [];
  page.on('request', (request) => {
    const { origin, pathname } = new URL(request.url());
    if (origin !== 'http://127.0.0.1:4173') externalRequests.push(request.url());
    if (chunkPaths.has(pathname)) requests.push(pathname);
  });

  await page.goto('/shop/');
  const makeSelect = page.getByLabel('Make', { exact: true });
  const modelSelect = page.getByLabel('Model', { exact: true });
  const yearSelect = page.getByLabel('First-use year', { exact: true });
  await expect(makeSelect).toBeEnabled();
  expect(requests).toEqual([indexPath]);

  await makeSelect.selectOption(first.name);
  await modelSelect.selectOption(model.name);
  await yearSelect.selectOption(String(entry.year));
  await expect(page.getByText(`${entry.dimensions.length!.median} mm`, { exact: true }).first()).toBeVisible();
  expect(requests).toEqual([indexPath, makePath]);

  await makeSelect.selectOption(second.name);
  await expect(modelSelect).toHaveValue('');
  await expect(yearSelect).toHaveValue('');
  await expect(yearSelect).toBeDisabled();
  await expect(modelSelect).toBeEnabled();
  expect(requests).toEqual([indexPath, makePath, secondPath]);
  expect(Object.keys(manifest).some((source) => source.endsWith('/data/selector.json'))).toBe(false);
  expect(externalRequests).toEqual([]);
});

test('shows unavailable measurements', async ({ page }) => {
  const fixture = structuredClone(make);
  const year = fixture.models.find(({ name }) => name === model.name)!.years.find(({ year }) => year === entry.year)!;
  delete year.dimensions.height;
  year.complete = false;
  await page.route(makePath, (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(fixture)};` }));

  await page.goto('/shop/');
  await page.getByLabel('Make', { exact: true }).selectOption(first.name);
  await page.getByLabel('Model', { exact: true }).selectOption(model.name);
  await page.getByLabel('First-use year', { exact: true }).selectOption(String(entry.year));
  await expect(page.getByText('Height', { exact: true }).locator('..')).toContainText('Unavailable');
});

test('shows a request error and ignores a response from an earlier selection', async ({ page }) => {
  let releaseFirst!: () => void;
  const firstResponse = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  await page.route(makePath, async (route) => {
    await firstResponse;
    await route.continue();
  });
  await page.route(secondPath, (route) => route.fulfill({ status: 503 }));

  await page.goto('/shop/');
  const makeSelect = page.getByLabel('Make', { exact: true });
  const firstRequest = page.waitForRequest((request) => new URL(request.url()).pathname === makePath);
  await makeSelect.selectOption(first.name);
  await firstRequest;
  await expect(page.getByRole('status')).toHaveText('Loading models…');
  await makeSelect.selectOption(second.name);
  const error = page.getByRole('alert');
  await expect(error).toHaveText(`Could not load models for ${second.name}.`);

  const response = page.waitForResponse((response) => new URL(response.url()).pathname === makePath);
  releaseFirst();
  await (await response).finished();
  // Select the first make again to verify its cached response is usable.
  await expect(error).toHaveText(`Could not load models for ${second.name}.`);
  await makeSelect.selectOption(first.name);
  await page.getByLabel('Model', { exact: true }).selectOption(model.name);
});
