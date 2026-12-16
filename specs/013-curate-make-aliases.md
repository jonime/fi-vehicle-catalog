# 013 – Curate `data/make-aliases.csv`

## Status

todo

## Problem / motivation

The register contains make spellings and variants that should be one make or be dropped (e.g. `Datsun-Nissan`, `Lada-Vaz`, `Ford-CNG-Technik`, `Jaguar Land Rover Limited`, `GM Daewoo`). They show up as separate makes in the catalog and split the vehicle counts. (Former AGENTS.md backlog item 1.)

## Scope and approach

- Build the catalog (`npm run download && npm run build`) and list all makes in `dist/catalog.json` plus the raw make names behind small makes.
- Add `key,make` rows to `data/make-aliases.csv`:
  - `Datsun-Nissan` → Nissan (or Datsun – decide from the vehicle counts and say why in the PR);
  - `Lada-Vaz` → Lada; `Ford-CNG-Technik` → Ford; `Jaguar Land Rover Limited` → the right brand (Jaguar or Land Rover – check the models); `GM Daewoo` → Daewoo;
  - any further obvious duplicates found in the full list (case, hyphen/space variants, legal-entity suffixes).
- Add to `data/excluded-makes.csv` anything that is not a passenger-car make (with a `reason`).
- Keys come from `makeKey` (upper-case, no accents or punctuation); no commas in values.
- Record before/after numbers (makes count, share of vehicles in the top makes) in the PR description.

## Acceptance criteria

- [ ] Every example above is resolved (merged, or documented in the PR as intentionally left).
- [ ] Number of makes in the catalog is lower and no vehicles are lost except through explicit exclusions.
- [ ] `data/` validation passes (spec 003, if done) and `npm run check` passes.
- [ ] `AGENTS.md` Status numbers are updated if they changed (makes count).

## Out of scope

- Model-level curation (014, 015), BMW/Mercedes grouping (decided against, see `AGENTS.md`).

## How to verify

```sh
npm run check
npm run download && npm run build
npm run report        # if spec 004 is done; compare make count and unmapped share
```

## Depends on

003 and 004 (both preferred, not hard blockers).
