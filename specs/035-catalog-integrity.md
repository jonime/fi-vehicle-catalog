# 035 – Validate catalog measurements and family totals

## Status

done

## Problem / motivation

`catalogTotals()` checks field types and counts but accepts a group of ten vehicles with eleven length samples and a minimum above the maximum. It also skips family summaries. A shopper can see either a model or a family, so both need the same checks before publication.

## Scope and approach

Extend [src/sanity.ts](../src/sanity.ts) and the existing `npm run sanity` command. Validate the generated catalog before computing totals. Keep the existing thresholds and count each published model-year once, even when it contributes to a family.

- Require unique make names, unique model names and unique family names within each make, and unique years within each model or family. Compare canonical display names exactly. Allow a model to share its family's name when explicitly mapped to that family.
- Use one validator for model and family years. Retain the existing shape, finite number and completeness checks. For each present measurement require `min ≤ median ≤ max` and an integer `1 ≤ n ≤ vehicles`. Missing measurements remain valid.
- Check membership in both directions. Each family lists at least one distinct published member, with no duplicates. Each listed model points back to that family and every mapped model is listed. Standalone models remain valid without a family.
- A family's years must equal the union of its members' published years. For each year, sum the contributing vehicle counts. For each dimension, sum the available sample counts and compare the smallest minimum and largest maximum. Omit a dimension when no member reports it.

A pooled median cannot generally be recovered from member medians. Check its bounds here and keep testing the actual calculation from raw measurements in [test/model-families.test.ts](../test/model-families.test.ts).

## Acceptance criteria

- [x] Tests in `test/sanity.test.ts` reject inverted ranges, out-of-range medians, excessive samples, duplicate names or years, broken membership, and incorrect family years, totals or ranges.
- [x] Valid fixtures cover equal bounds, partial measurements, members available in different years, explicit self-mapping and makes without families. Adding a valid family leaves catalog totals unchanged.
- [x] The CLI exits nonzero for invalid input and identifies the affected make, model or family, year and measurement where applicable.
- [x] A full catalog passes with unchanged model, vehicle and completeness totals for the same inputs.

## Out of scope

Changing aggregation, mappings, thresholds, JSON structure or runtime client validation.

## How to verify

With the cached Traficom archive and source metadata available, compare the sanity summary with the base revision using the same snapshot and settings.

```sh
npm run check
npm run build:if-stale
npm run sanity
```

## Depends on

Required 005 and 032.
