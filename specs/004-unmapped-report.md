# 004 – `report` script for curation progress

## Status

in-progress

## Problem / motivation

Curation (specs 013–015) uses `dist/unmapped.csv`, sorted by vehicle count. The worklist counts vehicles before the minimum-per-year filter. A coverage percentage needs counts from the published catalog population.

## Scope and approach

- Add `scripts/report.ts` and `"report": "node scripts/report.ts"` to `package.json`.
- Keep the worklist's first four columns (`make,model,vehicles,allCaps`) and append `key,catalogVehicles`. Emit one row per unmapped canonical make and rewritten model key. `vehicles` is the pre-filter worklist count. `catalogVehicles` counts only that key's vehicles in published year groups, even if the group combines several keys by display name. Include any unmapped key that contributes to a published group. Keep sorting by worklist volume.
- Read `dist/unmapped.csv` with a quote-aware parser and read `dist/catalog.json`. Explain how to regenerate missing outputs or an older worklist schema.
- Print catalog totals for makes, models, combinations, and vehicles. Report the share of catalog vehicles whose year group has all four measured core dimensions using the sum of vehicles in `complete` groups divided by all catalog vehicles. Share the catalog aggregation with 005.
- Report the number of unmapped rows, auto-prettified rows, worklist vehicles, and unmapped catalog vehicles. The unmapped catalog share is unmapped catalog vehicles divided by all catalog vehicles. Report an unavailable share when the denominator is zero.
- List the top N unmapped makes and models by worklist vehicles (`--top=N`, default 20). Include per-make catalog and unmapped catalog vehicle counts for curation comparisons.
- Put aggregation in a pure function that takes parsed data. Provide plain-text output and a single JSON object via `--json`. Use `catalog` for `makes`, `models`, `combinations`, `vehicles`, and `completeVehicleShare`, and `unmapped` for `rows`, `autoPrettifiedRows`, `worklistVehicles`, `catalogVehicles`, and `catalogVehicleShare`. Document per-make and ranking fields. Express JSON shares as fractions from 0 to 1, with `null` for an empty catalog. The human report displays percentages.
- Document the command in `README.md` and in `AGENTS.md` Conventions (curation worklist section).

## Acceptance criteria

- [x] `npm run report` prints the numbers above after a local build.
- [x] `npm run --silent report -- --json` prints a single JSON object with the same numbers.
- [x] Tests cover quoted CSV values, zero denominators, and a model with 19 worklist vehicles but only 10 catalog vehicles. If it is the entire catalog, its unmapped catalog share is 100%.
- [x] Missing `dist/` files produce a helpful error and non-zero exit code.

## Out of scope

- Changing the unmapped criterion in `src/catalog.ts` (a canonical key with no override), normalization rules, or public catalog JSON.
- Posting the report anywhere (spec 012).

## How to verify

```sh
npm run typecheck && npm test
npm run download && npm run build   # needs the Traficom zip (~206 MB) in .cache/
npm run report
npm run --silent report -- --json
```

## Depends on

None.
