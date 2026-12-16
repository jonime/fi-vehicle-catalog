# 015 – Strip variant junk from model names

## Status

todo

## Problem / motivation

Engine and trim text in `kaupallinenNimi` can split a model across names. Existing rules already handle examples such as `Hiace 2.5 D-4D`, `ID. BUZZ GTX`, `S60 T6 Twin Engine`, and the spelling of `V40 (cross Country)`. `CLE 300 4MATIC` remains distinct under the Mercedes-Benz naming policy. Use these as regression examples and find unresolved patterns in the current output.

## Scope and approach

- Use a fixed snapshot and inspect `dist/unmapped.csv` and the catalog model lists. Start with unresolved high-volume patterns.
- Put make-specific merges in `data/model-rules.csv`. Use anchored rules for one-off cases and adjust overrides to match the rewritten keys when needed. Use `src/normalize.ts` for genuinely shared logic and model overrides for display styling.
- Follow `AGENTS.md` Decisions. Preserve body-style distinctions, established family exceptions, and BMW/Mercedes variants, including meaningful drivetrain designations. Restrict changes to those makes to spelling fixes and the documented removal of genuine junk.
- Test each new rule with real positive examples and similar entries that should stay distinct. Keep regression coverage for existing examples relevant to the edited rules.
- Compare affected groups before and after using the same snapshot and thresholds. Report the largest changes in kerb-mass and dimension ranges, which keys merged, and vehicle-count changes explained by groups crossing `MIN_VEHICLES`.

## Acceptance criteria

- [ ] Each new merge follows the naming policy. Document uncertain cases kept distinct.
- [ ] Every new rule has a test.
- [ ] Before/after comparisons account for changed groups and vehicle totals and show that distinct bodies and protected variants remain separate.
- [ ] `npm run typecheck && npm test` passes.

## Out of scope

- Family grouping for BMW/Mercedes.
- Recovering Mercedes with a missing name (016).

## How to verify

```sh
npm run typecheck && npm test
npm run build && npm run report   # repeat before and after against the same downloaded archive
```

## Depends on

004, 014.
