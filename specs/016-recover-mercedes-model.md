# 016 – Recover Mercedes cars with missing `kaupallinenNimi`

## Status

todo

## Problem / motivation

About 10,900 Mercedes-Benz passenger cars (5.3 % of the make) have no `kaupallinenNimi` and are dropped from the catalog. The class might be recoverable from `mallimerkinta`, which is always filled (e.g. `XC60 Farmari (AC) 5ov 1969cm3 A` for Volvo; see `FINDINGS.md` §1). (Former AGENTS.md backlog item 4.)

## Scope and approach

- Take a sample of Mercedes rows with empty `kaupallinenNimi` from `.cache/Ajoneuvorekisteri.zip` (DuckDB scripts in `scripts/exploration-python/` show how to query it) and look at the `mallimerkinta`, `variantti` and `versio` values.
- If a reliable pattern exists (e.g. `C 200`, `E 220 CDI`, `A 180`), add a fallback in `src/catalog.ts`/`src/normalize.ts`: when `kaupallinenNimi` is empty and make is Mercedes-Benz, derive the model from `mallimerkinta`. Keep each model a separate entry (no class grouping; see `AGENTS.md` Decisions) and use the same naming as the rows that do have a name.
- If no reliable pattern exists, document the findings in `FINDINGS.md` (a short subsection with counts and examples) and change nothing else; close the spec as done with that outcome.
- Add tests with real examples for any new rule.

## Acceptance criteria

- [ ] Either: a share of the ~10,900 vehicles (state how many) is recovered under correct model names, with tests; or `FINDINGS.md` explains why it is not possible.
- [ ] No existing Mercedes entries change name or count except for the added vehicles.
- [ ] `AGENTS.md` Status and `FINDINGS.md` numbers are updated.
- [ ] `npm run check` passes.

## Out of scope

- The same recovery for other makes (Volvo 3.0 %, BMW 2.3 %) – write a follow-up spec if the approach works.

## How to verify

```sh
npm run check
npm run download && npm run build
# compare the Mercedes-Benz vehicle total in dist/catalog.json before/after
```

## Depends on

004 (preferred, for before/after numbers).
