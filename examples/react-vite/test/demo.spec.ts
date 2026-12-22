import { expect, test } from '@playwright/test';

const demo = '/shop/demo/';
const data = demo + 'data/';

test('selects a standalone model by keyboard and a hybrid family by pointer', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith(data)) requests.push(path.slice(data.length));
  });
  await page.goto(demo);
  const search = page.getByRole('combobox', { name: 'Search make or model' });
  const make = page.getByLabel('Make', { exact: true });
  const year = page.getByLabel('Year', { exact: true });
  const matches = page.getByRole('listbox', { name: 'Vehicle matches' });
  const option = (name: string) => matches.getByRole('option', { name, exact: true });
  await expect(search).toBeEnabled();
  expect(requests).toEqual(['index.json']);

  await search.pressSequentially('toyota chr');
  await expect(option('Toyota C-HR')).toBeVisible();
  await expect(page.getByRole('status')).toContainText('match');
  await search.press('ArrowUp');
  await expect(search).toHaveAttribute('aria-activedescendant', /suggestion-/);
  await search.press('Escape');
  await expect(matches).toBeHidden();
  await expect(search).not.toHaveAttribute('aria-activedescendant');
  await search.fill('toyota chr!');
  await search.press('ArrowDown');
  await expect(option('Toyota C-HR')).toHaveAttribute('aria-selected', 'true');
  expect(requests).toEqual(['index.json', 'selector.json']);
  await search.press('Enter');
  await expect(make).toHaveValue('Toyota');
  await expect(page.getByLabel('Model', { exact: true })).toHaveValue('C-HR');
  await year.selectOption('2018');
  await expect(page.getByRole('heading', { name: 'Vehicle dimensions' })).toBeVisible();
  expect(requests).toEqual(['index.json', 'selector.json', 'makes/toyota.json']);

  await search.fill('bmw 320d');
  await expect(option('BMW 320d')).toBeVisible();
  await page.getByLabel('Selection mode').selectOption('hybrid');
  await expect(matches).toBeHidden();
  await expect(search).toHaveValue('');
  await expect(year).toBeDisabled();
  await search.fill('bmw 320d');
  await expect(page.getByRole('status')).toHaveText('No matches.');
  await search.clear();
  await expect(page.getByRole('status')).toBeEmpty();
  await search.fill('bmw 3 ser');
  await option('BMW 3 Series').click();
  await expect(make).toHaveValue('BMW');
  await expect(page.getByLabel('Model family')).toHaveValue('3 Series');
  await year.selectOption('2018');
  const variant = page.getByLabel('Exact variant');
  await variant.selectOption('320d');
  await expect(page.getByRole('heading', { name: '320d dimensions' })).toBeVisible();
  expect(requests).toEqual(['index.json', 'selector.json', 'makes/toyota.json', 'makes/bmw.json']);
});

test('a late make response cannot overwrite a newer search selection', async ({ page }) => {
  let releaseToyota!: () => void;
  const holdToyota = new Promise<void>((resolve) => {
    releaseToyota = resolve;
  });
  const toyotaFile = data + 'makes/toyota.json';
  await page.route(toyotaFile, async (route) => {
    await holdToyota;
    await route.continue();
  });
  await page.goto(demo);
  const search = page.getByRole('combobox', { name: 'Search make or model' });
  const make = page.getByLabel('Make', { exact: true });
  const model = page.getByLabel('Model', { exact: true });
  const year = page.getByLabel('Year', { exact: true });
  try {
    await search.fill('toyota chr');
    const started = page.waitForRequest(toyotaFile);
    await page.getByRole('option', { name: 'Toyota C-HR', exact: true }).click();
    await started;
    await search.fill('vw golf');
    await page.getByRole('option', { name: 'Volkswagen Golf', exact: true }).click();
    await year.selectOption('2018');
    await expect(page.getByRole('heading', { name: 'Vehicle dimensions' })).toBeVisible();
    const late = page.waitForResponse(toyotaFile);
    releaseToyota();
    await (await late).finished();
    await expect(make).toHaveValue('Volkswagen');
    await expect(model).toHaveValue('Golf');
    await expect(year).toHaveValue('2018');
  } finally {
    releaseToyota();
  }
});

test('dropdowns still work after a selector load failure', async ({ page }) => {
  await page.route(data + 'selector.json', (route) => route.fulfill({ status: 503 }));
  await page.goto(demo);
  await page.getByRole('combobox', { name: 'Search make or model' }).fill('toyota chr');
  await expect(page.getByRole('status')).toContainText('Could not load search');
  await page.getByLabel('Make', { exact: true }).selectOption('Toyota');
  await page.getByLabel('Model', { exact: true }).selectOption('C-HR');
  await page.getByLabel('Year', { exact: true }).selectOption('2018');
  await expect(page.getByRole('heading', { name: 'Vehicle dimensions' })).toBeVisible();
});
