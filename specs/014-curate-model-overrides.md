# 014 – Curate model display names from `dist/unmapped.csv`

## Status

todo

## Problem / motivation

Models that are not in `data/model-overrides.csv` get an auto-prettified name, which is wrong for acronyms and special spellings (`Rav4`, `T-roc`, `Gti`, `Cx-5`, `Id.3`). `dist/unmapped.csv` (columns: `make,model,vehicles,allCaps`) lists these sorted by vehicle count. (Former AGENTS.md backlog item 2.)

## Scope and approach

- Build the catalog, then work through `dist/unmapped.csv` for the top 30 makes by vehicle count, highest `vehicles` first, and add `make,key,model` rows to `data/model-overrides.csv` (key via `modelKey`; correct casing for acronyms such as `GTI`, `CX-5`, `ID.3`, `RAV4`, `T-Roc`). Rows with `allCaps=true` are the most likely wrong.
- Work in batches (e.g. per 5 makes) and commit each batch separately.
- Stop when the remaining unmapped rows for the top 30 makes each cover fewer than 100 vehicles, or when 90 % of vehicles of those makes are in mapped models, whichever comes first. Record the before/after numbers in the PR description.
- Do not group models into families (see `AGENTS.md` Decisions); only fix display names.
- Variant junk in names (`Hiace 2.5 D-4D…`) is spec 015, not this one.

## Acceptance criteria

- [ ] `data/model-overrides.csv` covers the stop condition above.
- [ ] No vehicles are lost or merged across different models (compare total vehicles before and after).
- [ ] `npm run check` passes (including data validation if spec 003 is done).
- [ ] Before/after unmapped share is in the PR description.

## Out of scope

- Make aliases (013), variant-junk stripping (015), Mercedes recovery (016).

## How to verify

```sh
npm run check
npm run download && npm run build
npm run report        # if spec 004 is done; otherwise compare wc -l dist/unmapped.csv before/after
```

## Depends on

003, 004 (both preferred); 013 so make names are final before model names are curated.
