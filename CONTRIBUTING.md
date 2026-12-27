# Contributing to fi-vehicle-catalog

Read the [project decisions and conventions](AGENTS.md) before changing catalog behavior or mapping rules. The [roadmap](ROADMAP.md) explains priorities and the [specs index](specs/README.md) tracks status and dependencies. The [data findings](FINDINGS.md) document source fields, coverage, and measurement gaps.

## Set up the repository

Use Node.js 24 or newer. The repository's [`.nvmrc`](.nvmrc) selects Node.js 26. Catalog builds also require `unzip` on your PATH.

```sh
npm ci
npm run check
```

`npm run check` runs the formatting check, typecheck, and tests, including mapping-table validation. Use `npm run format` to apply Prettier.

`npm run typecheck` runs the root check for source, scripts, tests and demos. The package check (`tsconfig.package.json`) and tooling check (`tsconfig.tooling.json`) also enforce `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. The tooling check covers all TypeScript under `src/` and `scripts/`, including nested directories. All three checks run without generated files or compiler output.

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

### Original baseline (spec 039)

Both reports below use the **2026-09-30** Traficom snapshot (archive last modified 2026-10-14 at 09:42:59 UTC, 206,045,446 bytes) with `MIN_YEAR=1950` and `MIN_VEHICLES=10`. The shared selector SHA-256 is `6ad77da9d4a125bf1aaef1d24f2abdd015645354950e13382c9baeb70e67f5f2`.

The original fixture at `ccec7d1` has SHA-256 `b0d34a4bf1a0398af04c768a4d79edf2f301a8047351e2d9605604302bf59aa0`. All 12 positive targets were available, all six documented positive examples ranked first, and all four expected empty results passed.

| Selection mode |  First place |     Top three |
| -------------- | -----------: | ------------: |
| Overall        | 9/12 (75.0%) | 11/12 (91.7%) |
| Model          |  7/9 (77.8%) |  9/9 (100.0%) |
| Family         | 1/1 (100.0%) |  1/1 (100.0%) |
| Hybrid         |  1/2 (50.0%) |   1/2 (50.0%) |

### Expanded coverage (spec 042)

The expanded fixture at `b7aecf2` retains the original cases and has SHA-256 `ccc57d5e7ff11b65470fad0227f4ce026e99efb2379f994f5dadd6d9b5c01960`. The added cases draw from high-volume makes in the curation report. We checked each positive target against the selector for its mode and reproduced the report byte for byte.

| Selection mode | Available | Unavailable |   First place |     Top three | Expected empty passed |
| -------------- | --------: | ----------: | ------------: | ------------: | --------------------: |
| Overall        |        39 |           0 | 28/39 (71.8%) | 31/39 (79.5%) |                   9/9 |
| Model          |        14 |           0 | 10/14 (71.4%) | 12/14 (85.7%) |                   3/3 |
| Family         |        11 |           0 | 10/11 (90.9%) | 10/11 (90.9%) |                   3/3 |
| Hybrid         |        14 |           0 |  8/14 (57.1%) |  9/14 (64.3%) |                   3/3 |

Short prefixes account for every result below first place that still returned its target. In model mode, `vw golf` put Golf first, Golf Plus second, and Golf Sportsvan third. The fixture counts Golf and Golf Sportsvan as separate intents. `bmw 32` put 320d xDrive third, after 320Ci and 320d. In hybrid mode, `bmw x` returned X1 through X7 followed by XM. The fixture counts X3 and X5 as separate intents at ranks three and five. Both Golf Sportsvan and the BMW choices appear in the selector for their respective modes.

| Mode   | Query with no suggestions | Intended choice       | Control and outcome                                                                                      |
| ------ | ------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------- |
| Model  | `mb c200`                 | Mercedes-Benz C 200   | `mercedes-benz c200` ranks first. The make abbreviation is unsupported.                                  |
| Model  | `mb e220 d`               | Mercedes-Benz E 220 d | `mercedes-benz e220 d` ranks first. The same abbreviation misses a second variant.                       |
| Family | `bmw 3 sarja`             | BMW 3 Series          | `bmw 3 series` ranks first. The Finnish family wording is unsupported.                                   |
| Hybrid | `mercedes c diesel`       | Mercedes-Benz C-Class | The supported `mercedes` prefix still needs a visible choice name. `mercedes-benz c-class` ranks first.  |
| Hybrid | `mersu c-sarja`           | Mercedes-Benz C-Class | `mercedes-benz c-sarja` also returns no suggestions. Replacing the nickname leaves unsupported wording.  |
| Hybrid | `mercedes-benz c-sarja`   | Mercedes-Benz C-Class | `mercedes-benz c-class` ranks first. The Finnish family wording is unsupported.                          |
| Hybrid | `mersu c-class`           | Mercedes-Benz C-Class | `mercedes-benz c-class` ranks first. The nickname is unsupported and has one qualifying comparison here. |

No positive miss came from an absent selector choice. The expected-empty cases cover inputs such as `bmw 320d` in family and hybrid modes, where the variant is hidden, and `toyota octavia`, where the named make and choice do not form a catalog pair. Octavia Combi and Golf Variant were considered during fixture design but were absent as separate selector choices on this snapshot. The final body-style examples use visible choices such as A4 Avant and A4 Limousine.

`mb` qualified for [spec 043](specs/043-search-aliases.md) because the full make retrieves two distinct visible choices. `mersu` has one full-make comparison that retrieves its target. The `c-sarja` comparison still misses with the full make, so it does not supply a second case for an alias alone.

These hand-written cases cannot estimate shopper traffic. The original and expanded scores use different fixtures and cannot establish a change in ranking quality. Add a fixture case and a regression assertion when adding a shopper alias.

### Mercedes-Benz abbreviation (spec 043)

The before and after reports use the same September 2026 selector and the same 42 positive and 12 expected-empty cases. The fixture SHA-256 is `d3ffe2b353bb9c5091cf69673b17c1892b68a6e06cc0dbfac51b77f915f678b4`.

| Selection mode    | Query        | First result before | First result after    |
| ----------------- | ------------ | ------------------- | --------------------- |
| Model             | `mb c200`    | No suggestions      | Mercedes-Benz C 200   |
| Model             | `mb e220 d`  | No suggestions      | Mercedes-Benz E 220 d |
| Family and hybrid | `mb c-class` | No suggestions      | Mercedes-Benz C-Class |

Each changed list matches the corresponding full-make query. The original search had no existing keys matching the prefix `mb` in any mode, and the complete results for `m` were identical before and after. All other fixture result lists stayed identical. First-place hits rose from 29/42 to 33/42, and top-three hits rose from 32/42 to 36/42. All 12 expected-empty cases passed in both runs.

## Submit a pull request

For a small, self-contained change, describe what changed, why, and how you verified it in the PR description. See [when to write a spec](AGENTS.md#specs-backlog) for work that needs a plan in advance.

Use a Conventional Commit PR title. Add `!` for a deliberate rename or removal of a published make, model, or make-file path. Include the before-and-after catalog results for data changes when available.

GitHub Actions runs project checks on relevant pull requests. Changes to the public client, search, shared types, demo, TypeScript configuration, packaging, package guide, React example, or catalog workflow run the full catalog build and packed Node.js and browser smoke checks. Other changes to `src/` or `data/` build and sanity-check the catalog when a Traficom cache is available. Test-only changes run project checks. Changes limited to `ROADMAP.md` and `specs/` skip the catalog workflow.

The job summary shows the curation report or a cache-miss notice. Same-repository PRs get an updated comment. PR reports show deltas when a saved catalog baseline matches the exact base commit, Traficom archive, build settings, and report format. Main builds save the baseline on pushes, scheduled runs, and manual runs on `main`.

Full catalog builds, Pages deployments, and npm releases share the Traficom archive cache. A HEAD request checks for new data and a matching snapshot skips the full download and cache upload. The catalog still builds and runs its sanity checks with the verified input.

Merges to `main` keep catalog validation. The npm release workflow evaluates the pending batch on Mondays at 07:00 UTC. Run it in **preview** mode to check a branch, or explicitly choose **publish** on current `main` to release all eligible changes and any snapshot update immediately. See [Automated releases](RELEASING.md#automated-releases) for the enablement switch and metadata recovery.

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
