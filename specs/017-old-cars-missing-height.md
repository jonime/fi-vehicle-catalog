# 017 – Old cars missing height: decide and implement

## Status

todo

## Problem / motivation

Many vehicles first used before 2005 lack a measured height in the register (see `FINDINGS.md` §2). The catalog can still give a measured height if at least one vehicle in the make/model/year group has a plausible value. Measure the gaps a shop customer actually encounters in the published catalog.

## Scope and approach

Start with analysis. Default to leaving height missing when the group has no measured value.

1. Use a recorded snapshot and build settings. Count published make/model/year groups without measured height and the vehicles in those groups. Use first-use-year buckets (<1990, 1990–1999, 2000–2004, and 2005+ as reference).
2. Document the default behavior in the README and public types. Missing measured height is an absent `dimensions.height`, and `complete` remains false. If the demo needs an explicit missing-height label, verify it with an incomplete entry.
3. If the measured gaps justify estimates, evaluate nearby years for the same make/model and body style. Test the estimate against held-out measured groups and record error, coverage, and acceptable error for the shop's use. Confirm that use with the owner before adding estimates to public output.
4. If approved, expose the estimate in a separate optional `estimatedHeight` field with the value and source years. Keep the measured `dimensions.height` and measured `complete` semantics used by 004 and 005. Document how the client or demo labels the estimate, and test that estimates do not count as measured coverage.
5. If external data is the preferred option, record the source and license and seek owner approval before importing it.

## Acceptance criteria

- [ ] The PR records the snapshot, measured gaps, and chosen behavior.
- [ ] The README and public types describe missing height. Any approved estimate is clearly labeled, includes source years, and has test coverage.
- [ ] The published measured completeness calculation stays consistent with 004 and 005.
- [ ] `npm run typecheck && npm test` passes.

## Out of scope

- Importing any external dataset without owner approval.

## How to verify

```sh
npm run typecheck && npm test
npm run download && npm run build
# If 004 is complete, run npm run report to verify measured coverage.
```

## Depends on

Required: none. Recommended: 004 for the measured completeness baseline.
