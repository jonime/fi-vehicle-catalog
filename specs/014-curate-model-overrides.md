# 014 – Curate model display names from `dist/unmapped.csv`

## Status

todo

## Problem / motivation

The catalog uses a trusted raw spelling or auto-prettifies the model key when no override exists. Both can miss official styling. Existing overrides already cover examples such as `RAV4` and `T-Roc`. Use the current `dist/unmapped.csv` to find display names that still need correction.

## Scope and approach

- Build the catalog on a fixed snapshot. Select the top 30 makes by baseline catalog vehicles and keep that list fixed for the comparison. Review candidate rows in descending `catalogVehicles` order, prioritizing `allCaps=true` among similarly sized candidates. Use the rewritten `key` from the 004 worklist when adding `make,key,model` overrides.
- Work in batches (e.g. per 5 makes) and commit each batch separately.
- Review every candidate covering at least 100 catalog vehicles, or stop when at least 90% of catalog vehicles in those makes have an override. Calculate coverage using 004's per-make catalog counts. Document reviewed spellings already correct without an override. Add overrides for styling corrections.
- Limit changes to display names. For each changed name, check for collisions with existing model names within the make. Compare affected year groups and their vehicle counts and dimensions before and after to verify that each prior model is still represented separately.
- Variant junk in names (`Hiace 2.5 D-4D…`) is spec 015, not this one.

## Acceptance criteria

- [ ] The PR records which review target was met, before/after unmapped catalog share, and any high-volume spellings kept as-is.
- [ ] Affected make/model/year groups retain their vehicle counts and dimensions after accounting for display-name changes. Distinct models remain distinct.
- [ ] `npm run typecheck && npm test` passes with data validation.

## Out of scope

- Make aliases (013), variant-junk stripping (015), Mercedes recovery (016).

## How to verify

```sh
npm run typecheck && npm test
npm run build && npm run report   # repeat before and after against the same downloaded archive
```

## Depends on

004, 013.
