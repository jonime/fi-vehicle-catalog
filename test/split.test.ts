import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '../src/client.ts';
import type { Catalog, YearEntry } from '../src/types.ts';

test('split writes deterministic selector names in client order', async () => {
  const year: YearEntry = { year: 2018, vehicles: 10, complete: false, dimensions: { length: { median: 4500, min: 4500, max: 4500, n: 10 } } };
  const years = [year];
  const catalog: Catalog = {
    generatedAt: '2026-10-01',
    source: { url: 'https://example.com/archive.zip', size: 1024, lastModified: '2026-09-30' },
    makes: [
      {
        name: 'BMW',
        models: [
          { name: '320d', family: '3 Series', years },
          { name: '320d xDrive', family: '3 Series', years },
          { name: 'i3', family: 'i3', years },
          { name: 'X2', years },
          { name: 'X10', years },
        ],
        families: [
          { name: '3 Series', models: ['320d', '320d xDrive'], years },
          { name: 'i3', models: ['i3'], years },
        ],
      },
      {
        name: 'Škoda',
        models: [
          { name: 'Octavia', years },
          { name: 'Octavia Combi', years },
        ],
      },
      {
        name: 'Toyota',
        models: [
          { name: 'RAV4', years },
          { name: 'Corolla', years },
        ],
      },
    ],
  };

  mkdirSync('.cache', { recursive: true });
  const dir = mkdtempSync(join('.cache', 'selector-test-'));
  try {
    mkdirSync(join(dir, 'dist'));
    writeFileSync(join(dir, 'dist/catalog.json'), JSON.stringify(catalog));
    const split = () => {
      execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/split.ts', import.meta.url))], { cwd: dir });
      return readFileSync(join(dir, 'dist/data/selector.json'), 'utf8');
    };
    const expected = [
      { name: 'BMW', models: ['320d', '320d xDrive', 'i3', 'X2', 'X10'], families: ['3 Series', 'i3', 'X2', 'X10'] },
      { name: 'Škoda', models: ['Octavia', 'Octavia Combi'] },
      { name: 'Toyota', models: ['RAV4', 'Corolla'], families: ['Corolla', 'RAV4'] },
    ];
    const first = split();
    assert.equal(first, JSON.stringify(expected));
    assert.equal(split(), first);

    const load = async (file: string) => JSON.parse(readFileSync(join(dir, 'dist/data', file), 'utf8'));
    // Run each documented helper against the same selector as the client.
    for (const file of ['README.md', 'docs/package-README.md']) {
      const blocks = readFileSync(file, 'utf8').matchAll(/```js\r?\n([\s\S]*?)```/g);
      const example = Array.from(blocks, (match) => match[1]).find((code) => code.includes('/data/selector.json'));
      assert.ok(example, `Missing selector example in ${file}`);
      const module = join(dir, `${basename(file)}.mjs`);
      const local = example.replace(/'[^']+\/data\/selector\.json'/, "'./dist/data/selector.json'");
      writeFileSync(module, `${local}\nexport { modelsFor };\n`);
      const { modelsFor } = await import(pathToFileURL(module).href);
      for (const selection of ['model', 'family', 'hybrid'] as const) {
        const client = createClient(load, { selection });
        for (const { name } of expected) {
          assert.deepEqual(modelsFor(name, selection), await client.models(name), `${file}: ${selection} ${name}`);
        }
      }
    }

    const models = createClient(load);
    const families = createClient(load, { selection: 'family' });
    assert.deepEqual(
      await models.makes(),
      expected.map(({ name }) => name),
    );
    for (const { name, models: modelNames, families: groupedNames } of expected) {
      assert.deepEqual(await models.models(name), modelNames);
      assert.deepEqual(await families.models(name), groupedNames ?? modelNames);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
