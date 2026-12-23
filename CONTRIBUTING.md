# Contributing to fi-vehicle-catalog

Read the [project decisions and conventions](AGENTS.md) before changing catalog behavior or mapping rules. The [roadmap](ROADMAP.md) explains priorities and the [specs index](specs/README.md) tracks status and dependencies. The [data findings](FINDINGS.md) document source fields, coverage, and measurement gaps.

## Set up the repository

Use Node.js 24 or newer. The repository's [`.nvmrc`](.nvmrc) selects Node.js 26. Catalog builds also require `unzip` on your PATH.

```sh
npm ci
npm run check
```

`npm run check` runs the formatting check, typecheck, and tests, including mapping-table validation. Use `npm run format` to apply Prettier.

`npm run typecheck` checks the repository with `tsconfig.json`, then checks the published TypeScript source with `tsconfig.package.json`. Both checks run without generated files or compiler output. The package check adds stricter rules for indexed access and optional properties. Applying those rules to scripts, tests, and the demo is follow-up work.

`npm run hooks:install` enables the optional pre-commit hook. It runs `npm run check` against the working tree, including unstaged changes. The Git setting is shared by linked worktrees and each uses its own checkout's hook script. Use `SKIP_HOOKS=1 git commit` to bypass it for one commit.

## Build and preview the catalog

```sh
npm run download
npm run build
npm run sanity
```

The download stores the Traficom archive in `.cache/` and skips the transfer when the source is unchanged. The build writes `dist/catalog.json` and `dist/unmapped.csv`. Keep the archive and extracted register CSV out of Git.

Use `npm run build:if-stale` after the download to reuse matching build outputs. `MIN_YEAR` defaults to 1950. `MIN_VEHICLES` defaults to 10 vehicles per make, model, and first-use year.

Run `npm run split` to create the package's JSON layout under `dist/data/`. Run `npm run demo` to build and serve the plain HTML demo, or `npm run site` to produce the static site in `site/`.

## Curate make and model names

1. Build the catalog and run `npm run report`. Start with high-volume entries in `dist/unmapped.csv` and compare the affected names and vehicle counts before and after the change.
2. Update the mapping CSVs in [`data/`](data/) using the formats and ordering rules in [AGENTS.md](AGENTS.md#conventions). Add a test for each new normalization rule or pattern.
3. Rebuild and run `npm run report`, `npm run sanity`, and `npm run check`.

Each worklist row represents one unmapped canonical key. The columns `make,model,vehicles,allCaps,key,catalogVehicles` include the pre-filter vehicle count and the count that reaches the published catalog. `allCaps=true` identifies an auto-prettified spelling that may need review. Rebuild if the worklist has an older schema.

`npm run report -- --top=10` limits the rankings to 10 results (default 20). `npm run --silent report -- --json` emits one JSON object. Its shares are fractions, or `null` for an empty catalog. `perMake` includes `catalogVehicles`, `unmappedCatalogVehicles`, and `worklistVehicles`. `topMakes` and `topModels` rank by pre-filter worklist vehicles.

## Measure search quality

With a cached register, build and split the catalog, then run the report offline.

```sh
npm run build:if-stale
npm run split
npm run search:report
```

The report uses the default search limit of 10 and the [hand-written query fixture](test/fixtures/search-queries.json). It shows the source metadata from the split index and SHA-256 digests of the selector and fixture. Compare ranking changes using the same two digests. Positive targets absent from the selector for their mode are counted as unavailable and excluded from the hit rates. Expected empty results are counted separately.

The initial baseline uses the **2026-09-30** Traficom snapshot (archive last modified 2026-10-14 at 09:42:59 UTC) and the default build settings. It covers 12 positive cases and four expected empty results. All positive targets were available, all six documented positive examples ranked first, and all four expected empty results passed.

| Selection mode |  First place |     Top three |
| -------------- | -----------: | ------------: |
| Overall        | 9/12 (75.0%) | 11/12 (91.7%) |
| Model          |  7/9 (77.8%) |  9/9 (100.0%) |
| Family         | 1/1 (100.0%) |  1/1 (100.0%) |
| Hybrid         |  1/2 (50.0%) |   1/2 (50.0%) |

The exploratory query `vw golf` placed Golf Sportsvan third, after Golf and Golf Plus. `bmw 32` placed 320d xDrive third, after 320Ci and 320d. Both prefixes match several plausible choices. `mercedes c diesel` returned no suggestions for C-Class in hybrid mode because the normalized query is neither an exact match nor a prefix of a visible family name.

These hand-written cases cover specific search behaviors and give family and hybrid modes only a few examples. The scores describe this fixture and snapshot. Review the returned choices and the intended match for each miss before proposing a ranking change. Add a fixture case and a regression assertion when adding a shopper alias.

## Submit a pull request

For a small, self-contained change, describe what changed, why, and how you verified it in the PR description. See [when to write a spec](AGENTS.md#specs-backlog) for work that needs a plan in advance.

Use a Conventional Commit PR title. Add `!` for a deliberate rename or removal of a published make, model, or make-file path. Include the before-and-after catalog results for data changes when available.

GitHub Actions runs project checks on relevant pull requests. Changes to the public client, search, shared types, demo, TypeScript configuration, packaging, package guide, React example, or catalog workflow run the full catalog build and packed Node.js and browser smoke checks. Other changes to `src/` or `data/` build and sanity-check the catalog when a Traficom cache is available. Test-only changes run project checks. Changes limited to `ROADMAP.md` and `specs/` skip the catalog workflow.

The job summary shows the curation report or a cache-miss notice. Same-repository PRs get an updated comment. PR reports show deltas when a saved catalog baseline matches the exact base commit, Traficom archive, build settings, and report format. Main builds save the baseline on pushes, scheduled runs, and manual runs on `main`.

Full catalog builds, Pages deployments, and npm releases share the Traficom archive cache. A HEAD request checks for new data and a matching snapshot skips the full download and cache upload. The catalog still builds and runs its sanity checks with the verified input.

## Find your way around

| Path                                                         | Purpose                                                    |
| ------------------------------------------------------------ | ---------------------------------------------------------- |
| [`src/index.ts`](src/index.ts)                               | Public catalog client                                      |
| [`src/catalog.ts`](src/catalog.ts)                           | Filtering, grouping, and aggregation                       |
| [`src/normalize.ts`](src/normalize.ts)                       | Key normalization and display spelling                     |
| [`src/plausible.ts`](src/plausible.ts)                       | Measurement plausibility limits                            |
| [`scripts/`](scripts/)                                       | Download, build, reporting, and package tooling            |
| [`scripts/exploration-python/`](scripts/exploration-python/) | DuckDB analyses behind the data findings                   |
| [`test/`](test/)                                             | Node.js tests                                              |
| [`docs/package-README.md`](docs/package-README.md)           | Consumer guide template staged as the npm package's README |
| [`RELEASING.md`](RELEASING.md)                               | Tarball checks, release rules, and publishing procedure    |
