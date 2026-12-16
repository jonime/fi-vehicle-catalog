# 016 – Recover Mercedes cars with missing `kaupallinenNimi`

## Status

todo

## Problem / motivation

In the snapshot studied in `FINDINGS.md`, about 10,900 Mercedes-Benz passenger cars (5.3% of the make) lack `kaupallinenNimi`. The catalog skips those rows. Investigate whether `mallimerkinta` reliably identifies the exact variant.

## Scope and approach

- Use a fixed snapshot. Sample eligible Mercedes-Benz rows with missing and present commercial names. Inspect `mallimerkinta`, `variantti`, and `versio`, and report source snapshot, sample sizes, matches, and ambiguous examples. Apply the catalog's class, body, and year filters when measuring eligible rows.
- Validate each candidate pattern on independently sampled rows with known `kaupallinenNimi`. Compare the recovered name with the canonical variant, including engine or drivetrain where present. Only ship patterns with corroborating examples and no observed mismatches in that validation sample.
- Apply a validated fallback only for eligible Mercedes-Benz rows with blank `kaupallinenNimi`. Keep ambiguous rows unresolved and retain the established display names of existing variants. Test known variants, similar ambiguous designations, and rows that already have commercial names.
- If no pattern qualifies, record the investigation in `FINDINGS.md` and complete the spec with that outcome.

## Acceptance criteria

- [ ] `FINDINGS.md` records the validation results, counts of eligible and recovered rows, and net added catalog vehicles after thresholds, or documents why the fallback was skipped.
- [ ] When recovery is implemented, existing entries keep their names and previously included vehicles. Count any new year groups that now meet `MIN_VEHICLES` separately.
- [ ] `AGENTS.md` Status reflects the outcome, and `npm run typecheck && npm test` passes.

## Out of scope

- The same recovery for other makes (Volvo 3.0 %, BMW 2.3 %) – write a follow-up spec if the approach works.

## How to verify

```sh
npm run typecheck && npm test
npm run build   # compare Mercedes-Benz entries before/after on the same downloaded archive
```

## Depends on

Required: none. Recommended: 004 for before/after totals.
