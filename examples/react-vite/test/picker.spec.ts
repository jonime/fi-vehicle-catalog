import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { CatalogIndex, MakeEntry } from 'fi-vehicle-catalog';

const assets = new URL('../public/vehicle-data/', import.meta.url);
const index: CatalogIndex = JSON.parse(readFileSync(new URL('index.json', assets), 'utf8'));
const [first, second] = index.makes;
const make: MakeEntry = JSON.parse(readFileSync(new URL(first.file, assets), 'utf8'));
const model = make.models.find(({ years }) => years.some(({ dimensions }) => dimensions.length));
const entry = model?.years.find(({ dimensions }) => dimensions.length);
if (!model || !entry?.dimensions.length || !second) throw new Error('Expected at least two makes and a published length');

const catalogPath = '/shop/vehicle-data/';
const makePath = catalogPath + first.file;

test('loads only the index and selected makes, then resets dependent selections', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.endsWith('.json')) requests.push(pathname);
  });

  await page.goto('/shop/');
  const makeSelect = page.getByLabel('Make', { exact: true });
  const modelSelect = page.getByLabel('Model', { exact: true });
  const yearSelect = page.getByLabel('First-use year', { exact: true });
  await expect(makeSelect).toBeEnabled();
  expect(requests).toEqual([catalogPath + 'index.json']);

  await makeSelect.selectOption(first.name);
  await modelSelect.selectOption(model.name);
  await yearSelect.selectOption(String(entry.year));
  await expect(page.getByText(`${entry.dimensions.length!.median} mm`, { exact: true }).first()).toBeVisible();
  expect(requests).toEqual([catalogPath + 'index.json', makePath]);

  await makeSelect.selectOption(second.name);
  await expect(modelSelect).toHaveValue('');
  await expect(yearSelect).toHaveValue('');
  await expect(yearSelect).toBeDisabled();
  await expect(modelSelect).toBeEnabled();
  expect(requests).toEqual([catalogPath + 'index.json', makePath, catalogPath + second.file]);
});

test('shows unavailable measurements', async ({ page }) => {
  const fixture = structuredClone(make);
  const year = fixture.models.find(({ name }) => name === model.name)!.years.find(({ year }) => year === entry.year)!;
  delete year.dimensions.height;
  year.complete = false;
  await page.route(makePath, (route) => route.fulfill({ json: fixture }));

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
    await route.fulfill({ json: make });
  });
  await page.route(catalogPath + second.file, (route) => route.fulfill({ status: 503 }));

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
