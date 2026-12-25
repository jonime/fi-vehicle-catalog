# 044 – Audit remaining model names and normalization gaps

## Status

done

## Problem / motivation

[014](014-curate-model-overrides.md) reviewed high-volume labels in the 30 largest makes. We know less about the names shoppers see for smaller makes. A key appears in `dist/unmapped.csv` when it lacks a display override. Many such names are already correct. The review should identify which spellings or groupings deserve a change and how many published vehicles they affect.

## Scope and approach

1. Build on a fixed Traficom snapshot. Record the source commit, archive digest, snapshot date, `MIN_YEAR` and `MIN_VEHICLES`. Use the JSON [curation report](../CONTRIBUTING.md#curate-make-and-model-names) to rank published makes by descending `perMake[].catalogVehicles`, breaking ties by Finnish make name. Exclude the largest 30 for this review.
2. Use `parseWorklist` in `src/report.ts` to select all remaining rows with `catalogVehicles > 0`. Identify a row by canonical make and rewritten `key`. Review in descending published count, using `allCaps` as a styling clue. The report's default rankings use pre-filter counts.
3. Compare each label with related models in `dist/catalog.json`, including names with overrides. Check `data/model-overrides.csv`, `data/model-rules.csv` and `data/model-families.csv` for existing decisions. Look for lost styling, leftover trim text, duplicate spellings and possible collisions between distinct bodies or variants. Follow the [naming policy](../AGENTS.md#decisions-do-not-change-without-asking).
4. Record the method and results in `FINDINGS.md`. Classify each reviewed key once as keep, spelling correction, possible grouping change or unresolved. Summarize accepted names by make. For every other key list its current label, published count, supporting evidence, uncertainty and recommended next step.

For scale, the 2026-09-30 snapshot at commit `e68c1fc` with the default settings yields 156 keys across 34 makes covering 40,017 published vehicles. Of these keys, 110 have `allCaps=true`. Recompute the review set for the selected snapshot.

## Acceptance criteria

- [x] The audit records the included makes, key counts and published vehicle counts. Totals across the four outcomes reconcile to the selected rows and the sum of `unmappedCatalogVehicles` for those makes. Count each key once even if multiple keys share a label.
- [x] Each proposed change identifies the affected make, key, current and proposed names, possible name collisions, family references and examples that must remain distinct. Separate confirmed corrections from cases needing owner judgment.
- [x] Rank follow-ups by published impact. Flag deliberate public renames or removals under the [release rules](../RELEASING.md#automated-releases). A review finding no corrections is a valid outcome.
- [x] The audit leaves mappings, published names, grouping, thresholds and measurements unchanged. Only aggregate findings appear in Git.

## Out of scope

Applying corrections, revisiting all high-volume makes, interpreting unmapped share as an error rate or adding search aliases. Handle confirmed fixes separately with regression tests and fixed-snapshot comparisons.

## How to verify

```sh
npm run check
npm run build:if-stale
npm run sanity
npm run --silent report -- --json --top=0
sha256sum .cache/Ajoneuvorekisteri.zip
```

Recreate the review set from the same inputs and reconcile the totals by make. Spot-check a retained spelling and each proposed correction against the catalog and mapping tables. Keep register files and generated worklists out of Git.

## Depends on

Required 004, 014, 015 and 032. Recommended 035.
