import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const workflow = '.github/workflows/build-catalog.yml';
const fullPaths = [
  'demo/main.ts',
  'demo/search/index.html',
  'src/search.ts',
  'src/search-entry.ts',
  'src/selector-loader.d.ts',
  'src/client.ts',
  'src/types.ts',
  'src/catalog-loader.d.ts',
  'src/index.ts',
  'tsconfig.json',
  'tsconfig.package.json',
  'tsconfig.tooling.json',
  'scripts/package.ts',
  'scripts/package-smoke.ts',
  'docs/package-README.md',
  'examples/react-vite/src/VehiclePicker.tsx',
  'package.json',
  'package-lock.json',
  workflow,
];
const cachedPaths = ['src/normalize.ts', 'data/model-overrides.csv'];
const checksOnlyPaths = ['test/client.test.ts', 'scripts/report.ts', '.nvmrc', '.github/actions/build-catalog/action.yml'];
const docsOnlyPaths = ['ROADMAP.md', 'specs/036-pr-checks.md'];

test('catalog PR mode evaluates the entire changed path list', async () => {
  const script = fileURLToPath(new URL('../scripts/catalog-pr-mode.sh', import.meta.url));
  const run = promisify(execFile);
  const modeFor = async (...paths: string[]) => {
    const result = run('bash', [script], { timeout: 5000 });
    assert.ok(result.child.stdin);
    result.child.stdin.end(paths.map((path) => path + '\0').join(''));
    return (await result).stdout.trim();
  };

  for (const [paths, mode] of [
    [fullPaths, 'full'],
    [cachedPaths, 'cached-pr'],
    [[...checksOnlyPaths, ...docsOnlyPaths], 'checks-only'],
  ] as const) {
    for (const path of paths) {
      assert.equal(await modeFor(path), mode, path);
    }
  }
  assert.equal(await modeFor('data/model-overrides.csv', 'src/search.ts'), 'full');
  assert.equal(await modeFor('src/search.ts', 'data/model-overrides.csv'), 'full');
  assert.equal(await modeFor('test/client.test.ts', 'src/normalize.ts'), 'cached-pr');
});

test('catalog workflow PR path filters include source changes and exclude backlog docs', () => {
  const yaml = readFileSync(new URL(`../${workflow}`, import.meta.url), 'utf8');
  const pathsBlock = yaml.match(/^  pull_request:\r?\n    paths:\r?\n((?:      - [^\r\n]+\r?\n)+)/m)?.[1];
  assert.ok(pathsBlock, 'Expected a pull_request.paths list');
  const patterns = [...pathsBlock.matchAll(/^      - '([^']+)'\r?$/gm)].map(([, pattern]) => pattern);
  const triggers = (path: string) => patterns.some((pattern) => posix.matchesGlob(path, pattern));

  for (const path of [...fullPaths, ...cachedPaths, ...checksOnlyPaths]) {
    assert.ok(triggers(path), path);
  }
  for (const path of docsOnlyPaths) {
    assert.equal(triggers(path), false, path);
  }
});
