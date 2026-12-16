# 005 – CI sanity check on build output

## Status

done

## Problem / motivation

A bad mapping change or a changed Traficom file format can make the build output shrink or lose dimensions while all unit tests still pass. Nothing fails the scheduled build when the catalog becomes much smaller. (This merges former AGENTS.md backlog item 7 and the "fail the build on sharp drops" idea.)

## Scope and approach

- Add `scripts/sanity.ts` and `"sanity": "node scripts/sanity.ts"` that reads `dist/catalog.json` and fails (exit 1, readable message) when any of these is outside bounds:
  - makes: ≥ 50 (recorded baseline: 64);
  - models: ≥ 1,000 (recorded baseline: ~1,500);
  - make+model+year combinations: ≥ 6,000 (recorded baseline: ~9,900);
  - total vehicles: ≥ 2,200,000 (last build: ~2.73 M);
  - share of vehicles in complete groups: ≥ 99.0 % (last build: 99.8 %);
  - JSON is well-formed and every make has ≥ 1 model.
- Keep thresholds as named constants. Verify the limits against a full register build and record the snapshot and actual values. Print actual values alongside the limits.
- Reuse the catalog totals and measured completeness calculation from 004. Apply the limits in a pure function. Handle malformed JSON, invalid output structures, and zero-vehicle catalogs with clear failures.
- Run it in `.github/workflows/build-catalog.yml` after `npm run build` (non-PR runs) and in `pages.yml` after `npm run build`.
- Update the `Status` section of `AGENTS.md` if the baseline numbers change.

## Verified baseline

Full build of the 2026-09-30 Traficom register snapshot (zip last modified 2026-10-14): 64 makes, 1,526 models, 9,898 combinations, 2,613,099 catalog vehicles, and 99.89% of vehicles in complete groups.

## Acceptance criteria

- [x] `npm run sanity` passes against a fresh local build and prints the values it checked.
- [x] Tests cover the limit boundaries, below-limit metrics, and invalid or empty catalogs. Failures explain which check failed.
- [x] Both workflows run it after the build.

## Out of scope

- Comparing against the previous run's artifact (fixed thresholds only).
- Per-make checks.

## How to verify

```sh
npm run typecheck && npm test
npm run download && npm run build && npm run sanity
```

## Depends on

004.
