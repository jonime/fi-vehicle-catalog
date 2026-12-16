# 004 – `report` script for curation progress

## Status

todo

## Problem / motivation

Curation (specs 013–015) is worked from `dist/unmapped.csv` (columns: `make,model,vehicles,allCaps`, sorted by vehicle count). There is no quick way to see how much is left or to compare before/after a curation pass.

## Scope and approach

- Add `scripts/report.ts` and `"report": "node scripts/report.ts"` to `package.json`.
- Read `dist/unmapped.csv` and `dist/catalog.json` (after `npm run build`; fail with a clear message if missing) and print:
  - total vehicles in the catalog and vehicles in unmapped rows, and the **share still unmapped** (%);
  - number of unmapped model rows and how many have `allCaps=true`;
  - top N unmapped makes by vehicle count and top N unmapped models (N = 20 default, `--top=N`);
  - catalog totals: makes, models, make+model+year combinations, share of vehicles in complete (all four dimensions) groups.
- Keep the parsing and aggregation in a pure function in `src/` or `scripts/` that takes parsed data, so it can be unit-tested with a small fixture. Output plain text; add `--json` for machine-readable output (used by spec 012).
- Document the command in `README.md` and in `AGENTS.md` Conventions (curation worklist section).

## Acceptance criteria

- [ ] `npm run report` prints the numbers above after a local build.
- [ ] `--json` prints a single JSON object with the same numbers.
- [ ] The aggregation function has a test with a tiny fixture in `test/`.
- [ ] Missing `dist/` files produce a helpful error and non-zero exit code.

## Out of scope

- Changing what counts as "unmapped" in `src/catalog.ts`.
- Posting the report anywhere (spec 012).

## How to verify

```sh
npm run typecheck && npm test
npm run download && npm run build   # needs the Traficom zip (~206 MB) in .cache/
npm run report
```

## Depends on

None.
