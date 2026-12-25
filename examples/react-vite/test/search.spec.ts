import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import type { Manifest } from 'vite';

function fixtureOutput(fixture: string) {
  const output = new URL(`../dist/${fixture}/`, import.meta.url);
  const manifest: Manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', output), 'utf8'));
  expect(Object.keys(manifest)).toEqual(['index.html']);
  const script = manifest['index.html'].file;
  const files = readdirSync(output, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
  expect(files).toEqual(['index.html', 'manifest.json', script.split('/').at(-1)].sort());

  const bundle = readFileSync(new URL(script, output));
  console.log(`${fixture}: ${bundle.length} bytes raw, ${gzipSync(bundle).length} bytes gzip (production JS)`);
  return script;
}

test('emits only the search entry and sends no requests while typing', async ({ page }) => {
  fixtureOutput('selector');
  const script = fixtureOutput('search');
  const requests: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await page.goto('/shop/search/');
  const query = page.getByLabel('Search vehicles');
  await query.pressSequentially('skoda oct');
  await expect(page.getByText('Škoda Octavia', { exact: true })).toBeVisible();
  await query.fill('vw golf');
  await expect(page.getByRole('listitem').first()).toHaveText('Volkswagen Golf');
  await query.fill('mb c200');
  await expect(page.getByRole('listitem').first()).toHaveText('Mercedes-Benz C 200');
  await query.clear();
  await expect(page.getByRole('listitem')).toHaveCount(0);
  expect(requests).toEqual(['/shop/search/', '/shop/search/' + script]);
});
