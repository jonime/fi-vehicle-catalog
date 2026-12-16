# 013 – Curate `data/make-aliases.csv`

## Status

done

## Problem / motivation

Make variants can split vehicle counts across catalog names. The current tables already map `Datsun-Nissan`, `Lada-Vaz`, `Ford-CNG-Technik`, and `GM Daewoo`. Model rules already route `Jaguar Land Rover Limited` to Jaguar or Land Rover by model. The remaining work is to find unresolved spellings and verify existing coverage.

## Scope and approach

- Build and report against a fixed snapshot and fixed build thresholds. Review all makes and their raw names, including small makes and unmatched models under `Jaguar Land Rover Limited`.
- Add aliases for confirmed unresolved duplicates. Preserve model-based Jaguar/Land Rover routing and verify it on both brands. When an alias changes the canonical make for existing rules or overrides, carry those mappings across and test the resulting model identity.
- Add exclusions with a reason only when the evidence supports excluding the entire canonical make. Use `makeKey` for alias keys.
- Record before/after make counts, volume, and affected entries in the PR. Account separately for explicit exclusions and changes in which make/model/year groups meet `MIN_VEHICLES`.

## Acceptance criteria

- [ ] Existing examples are verified. The PR records unresolved cases that were corrected or kept distinct, including the evidence for ambiguous names.
- [ ] The snapshot comparison accounts for changes in vehicle count. A catalog make-count decrease is optional because the existing mappings may already cover the candidates.
- [ ] `npm run typecheck && npm test` passes with data validation.
- [ ] `AGENTS.md` Status numbers are updated if they changed (makes count).

## Out of scope

- Model-level curation (014, 015), BMW/Mercedes grouping (decided against, see `AGENTS.md`).

## How to verify

```sh
npm run typecheck && npm test
npm run build && npm run report   # repeat before and after against the same downloaded archive
```

## Depends on

003, 004.
