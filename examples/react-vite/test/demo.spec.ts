import { expect, test } from '@playwright/test';

const demo = '/shop/demo/';
const searchDemo = demo + 'search/';
const data = demo + 'data/';

test('selects a standalone model by keyboard and a hybrid family by pointer', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith(data)) requests.push(path.slice(data.length));
  });
  await page.goto(searchDemo);
  const search = page.getByRole('combobox', { name: 'Search make or model' });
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
  await expect(search).toHaveValue('Toyota C-HR');
  await expect(search).toBeFocused();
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
  await expect(search).toHaveValue('BMW 3 Series');
  await expect(search).toBeFocused();
  await year.selectOption('2018');
  const variant = page.getByLabel('Exact variant');
  await variant.selectOption('320d');
  await expect(page.getByRole('heading', { name: '320d dimensions' })).toBeVisible();
  expect(requests).toEqual(['index.json', 'selector.json', 'makes/toyota.json', 'makes/bmw.json']);
});

test('loads years for a Mercedes-Benz model selected through the make abbreviation', async ({ page }) => {
  await page.goto(searchDemo);
  const search = page.getByRole('combobox', { name: 'Search make or model' });
  await search.fill('mb c200');
  await page.getByRole('option', { name: 'Mercedes-Benz C 200', exact: true }).click();
  await expect(search).toHaveValue('Mercedes-Benz C 200');
  const year = page.getByLabel('Year', { exact: true });
  await expect(year).toBeEnabled();
  await expect(year.getByRole('option', { name: '2018', exact: true })).toHaveCount(1);
});

test('a late selector response cannot reopen suggestions after a mode change', async ({ page }) => {
  const selectorFile = data + 'selector.json';
  let releaseSelector!: () => void;
  const holdSelector = new Promise<void>((resolve) => {
    releaseSelector = resolve;
  });
  const selectorRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === selectorFile) selectorRequests.push(request.url());
  });
  await page.route(selectorFile, async (route) => {
    await holdSelector;
    await route.continue();
  });
  await page.goto(searchDemo);

  const search = page.getByRole('combobox', { name: 'Search make or model' });
  const matches = page.getByRole('listbox', { name: 'Vehicle matches' });
  const status = page.getByRole('status');
  try {
    const started = page.waitForRequest(selectorFile);
    await search.fill('bmw 320d');
    await started;
    await page.getByLabel('Selection mode').selectOption('hybrid');
    await expect(search).toHaveValue('');

    const response = page.waitForResponse(selectorFile);
    releaseSelector();
    const selector = await response;
    expect(await selector.finished()).toBeNull();
    expect(selector.ok()).toBe(true);
    // Let the page process the response before checking that the list stayed closed.
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(matches).toBeHidden();
    await expect(search).toHaveAttribute('aria-expanded', 'false');
    await expect(status).toBeEmpty();

    await search.fill('bmw 3 ser');
    await expect(matches.getByRole('option', { name: 'BMW 3 Series', exact: true })).toBeVisible();
    await search.press('Tab');
    await expect(matches).toBeHidden();
    await expect(status).toBeEmpty();
    expect(selectorRequests).toHaveLength(1);
  } finally {
    releaseSelector();
  }
});

test('retries a failed selector request on the next search and caches the response', async ({ page }) => {
  const selectorFile = data + 'selector.json';
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith(data)) requests.push(path.slice(data.length));
  });
  await page.route(selectorFile, (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto(searchDemo);

  const search = page.getByRole('combobox', { name: 'Search make or model' });
  const status = page.getByRole('status');
  const matches = page.getByRole('listbox', { name: 'Vehicle matches' });
  const toyota = matches.getByRole('option', { name: 'Toyota C-HR', exact: true });

  await search.fill('toyota ch');
  await expect(status).toHaveText('Could not load search. Try typing again.');
  await expect(matches).toBeHidden();
  expect(requests).toEqual(['index.json', 'selector.json']);

  const retried = page.waitForResponse(selectorFile);
  await search.press('r');
  expect((await retried).ok()).toBe(true);
  await expect(toyota).toBeVisible();
  await expect(status).toHaveText(/match(es)? shown\./);
  expect(requests).toEqual(['index.json', 'selector.json', 'selector.json']);

  await toyota.click();
  await expect(search).toHaveValue('Toyota C-HR');
  const year = page.getByLabel('Year', { exact: true });
  await expect(year).toBeEnabled();
  await expect(year.getByRole('option', { name: '2018', exact: true })).toHaveCount(1);

  await search.fill('vw golf');
  await expect(matches.getByRole('option', { name: 'Volkswagen Golf', exact: true })).toBeVisible();
  expect(requests).toEqual(['index.json', 'selector.json', 'selector.json', 'makes/toyota.json']);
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
  await page.goto(searchDemo);
  const search = page.getByRole('combobox', { name: 'Search make or model' });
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
    await expect(search).toHaveValue('Volkswagen Golf');
    await expect(page.getByRole('heading', { name: 'Vehicle dimensions' })).toBeVisible();
    await expect(year).toHaveValue('2018');
  } finally {
    releaseToyota();
  }
});

test('the dropdown demo works independently of the search selector', async ({ page }) => {
  await page.goto(demo);
  await expect(page.getByRole('heading', { name: 'Vehicle dropdown demo' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Search make or model' })).toHaveCount(0);
  await page.route(data + 'selector.json', (route) => route.fulfill({ status: 503 }));
  await page.getByRole('link', { name: 'Search demo' }).click();
  await expect(page).toHaveURL(searchDemo);
  await expect(page.getByLabel('Make', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Model', { exact: true })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Search make or model' }).fill('toyota chr');
  await expect(page.getByRole('status')).toContainText('Could not load search');

  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith(data)) requests.push(path.slice(data.length));
  });
  await page.getByRole('link', { name: 'Dropdown demo' }).click();
  await expect(page).toHaveURL(demo);
  await page.getByLabel('Make', { exact: true }).selectOption('Toyota');
  await page.getByLabel('Model', { exact: true }).selectOption('C-HR');
  await page.getByLabel('Year', { exact: true }).selectOption('2018');
  await expect(page.getByRole('heading', { name: 'Vehicle dimensions' })).toBeVisible();
  expect(requests).toEqual(['index.json', 'makes/toyota.json']);
});
