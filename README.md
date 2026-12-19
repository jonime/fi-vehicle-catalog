# fi-vehicle-catalog

Build pipeline for a catalog of passenger cars in Finnish road use: **make → model → year**, with **length, width, height (mm) and kerb mass (kg)**, plus the maximum allowed mass (`technicalMaxMass`, `legalMaxMass`, kg). Source: the Traficom vehicle register open data (CC BY 4.0, attribution required). The precomputed catalog is available on npm for Finnish web shops.

See [`FINDINGS.md`](FINDINGS.md) for the data feasibility study and [`AGENTS.md`](AGENTS.md) for design decisions and status, and [`specs/`](specs/README.md) for the planned tasks.

## Usage

Requires Node.js ≥ 24 (runs `.ts` natively) and `unzip` on the PATH. The `.nvmrc` selects Node 26 for supported version managers.

```sh
npm ci
npm run download   # Traficom zip (~206 MB) -> .cache/ (skipped when unchanged)
npm run build      # ~1 min -> dist/catalog.json + dist/unmapped.csv
npm run check
npm run report     # curation progress from dist/
npm run sanity     # check catalog size and completeness
```

Use `npm run build:if-stale` in place of `npm run build` to reuse a matching local build. Run `npm run download` first to check for a new snapshot.

`npm run report` summarizes the catalog and unmapped worklist. Run `npm run download && npm run build` first, and rebuild if the worklist has an older schema. Use `npm run report -- --top=10` to change the ranking limit (default 20), or `npm run --silent report -- --json` for one JSON object. JSON shares are fractions, or `null` for an empty catalog. `perMake` includes each make's `catalogVehicles`, `unmappedCatalogVehicles`, and pre-filter `worklistVehicles`; `topMakes` ranks those makes by worklist vehicles. `topModels` ranks worklist rows by `vehicles` and includes `make`, `model`, `key`, `allCaps`, and `catalogVehicles`. The worklist records one row per unmapped canonical key; its first four columns remain `make,model,vehicles,allCaps`, followed by `key,catalogVehicles`.

Environment variables for `build`: `MIN_VEHICLES` (default 10, drop make+model+year combinations with fewer vehicles) and `MIN_YEAR` (default 1950).

GitHub Actions runs checks on pull requests that touch project code, data, or tooling. Pull requests touching `src/` or `data/` also build and sanity-check the catalog when a Traficom cache is available. The job summary shows the curation report or a cache-miss notice. Same-repository pull requests also get one comment that updates on subsequent runs. Pushes to `main`, weekly runs, and manual runs on `main` publish a catalog baseline artifact. PR reports show deltas when the artifact matches the exact base commit, Traficom archive, build settings, and report format.

Full catalog builds, Pages deployments, and npm releases share the Traficom archive cache. A HEAD request checks for new data, and a matching snapshot skips the full Traficom download and cache upload. The catalog rebuilds and runs its sanity checks with the verified input.

### Optional pre-commit hook

Run `npm run hooks:install` once to enable the hook. It runs `npm run check` against the working tree, including unstaged changes, and blocks the commit if a check fails. The setting is stored in the repository's local Git config, which is shared by its linked worktrees. Each worktree uses the hook script from its own checkout.

To bypass the hook for one commit, run `SKIP_HOOKS=1 git commit` with your usual arguments.

## Output

`dist/catalog.json`:

```json
{
  "generatedAt": "...",
  "source": { "url": "...", "lastModified": "...", "size": 0 },
  "makes": [
    {
      "name": "Toyota",
      "models": [
        {
          "name": "Corolla",
          "years": [
            {
              "year": 2019,
              "vehicles": 1234,
              "complete": true,
              "dimensions": {
                "length": { "median": 4370, "min": 4370, "max": 4650, "n": 1200 },
                "width": {},
                "height": {},
                "mass": {},
                "technicalMaxMass": {},
                "legalMaxMass": {}
              }
            }
          ]
        }
      ]
    }
  ]
}
```

`year` is the year of `kayttoonottopvm` (first use), not a true model year. Values are the median over all vehicles in the group, with min/max, because variants differ within a model year. `complete` is true when all four dimensions exist. If the register supplies no plausible height for a make/model/year group, `dimensions.height` is absent and `complete` is false. The demo displays a dash for the missing measurement.

## Package

[fi-vehicle-catalog@0.1.0](https://www.npmjs.com/package/fi-vehicle-catalog/v/0.1.0) is the first public release. It includes an ESM client, TypeScript declarations, and static JSON data from the September 30, 2026 Traficom snapshot. See the [GitHub Release](https://github.com/jonime/fi-vehicle-catalog/releases/tag/v0.1.0) and the [release procedure](RELEASING.md).

```sh
npm install fi-vehicle-catalog@0.1.0
```

Copy the installed package's `data/` directory to your site's static assets. Point the client at the URL containing `index.json` and `makes/`.

```ts
import { createCatalogClient } from 'fi-vehicle-catalog';

const catalog = createCatalogClient({ baseUrl: '/vehicle-data' });
const makes = await catalog.makes();
```

You can also use `https://cdn.jsdelivr.net/npm/fi-vehicle-catalog@0.1.0/data` as the client’s `baseUrl` to load the published JSON from jsDelivr.

Node consumers can resolve the bundled index and read the data files locally.

```ts
import { readFile } from 'node:fs/promises';
import { createCatalogClient } from 'fi-vehicle-catalog';

const data = new URL('.', import.meta.resolve('fi-vehicle-catalog/data/index.json'));
const catalog = createCatalogClient({
  baseUrl: data.href,
  fetchJson: async (url) => JSON.parse(await readFile(new URL(url), 'utf8')),
});
```

## Layout

| Path                          | Purpose                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `scripts/download.ts`         | Downloads the Traficom zip into `.cache/`                                                                     |
| `scripts/build.ts`            | Streams the CSV, runs `buildCatalog`, writes `dist/`                                                          |
| `src/catalog.ts`              | Filtering, grouping, aggregation                                                                              |
| `src/normalize.ts`            | Normalization helpers: key rewrite rules (`data/model-rules.csv`), display casing fixes                       |
| `src/plausible.ts`            | Plausibility limits for dimensions                                                                            |
| `data/*.csv`                  | Hand-curated mapping tables (see `AGENTS.md`)                                                                 |
| `test/`                       | `node --test` tests                                                                                           |
| `specs/`                      | One markdown spec per planned task, with index and workflow (see `specs/README.md`)                           |
| `scripts/exploration-python/` | One-off DuckDB analyses behind `FINDINGS.md`                                                                  |
| `.cache/`                     | Git-ignored downloads (zip, `exploration/` raw data)                                                          |
| `.worktreeinclude`            | Git-ignored files copied into new worktrees (Traficom zip, `source.json`, catalog, worklist and build marker) |

## License

Code: [MIT](LICENSE). The generated catalog data is derived from the Traficom vehicle register open data (CC BY 4.0); keep the attribution "Source: Traficom, vehicle register open data (CC BY 4.0)" when you publish or use it.
