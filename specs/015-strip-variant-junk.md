# 015 – Strip variant junk from model names

## Status

todo

## Problem / motivation

For several makes `kaupallinenNimi` contains engine, trim or variant text, so one model appears under many names: `Hiace 2.5 D-4D…`, `ID. BUZZ GTX…`, `S60 T6 Twin Engine`, `V40 (cross Country)`, `CLE 300 4MATIC`. (Former AGENTS.md backlog item 3.)

## Scope and approach

- Use `dist/unmapped.csv` and the model lists in `dist/catalog.json` to collect the patterns per make.
- Decide per make between (a) a rule in `src/normalize.ts` (e.g. strip trailing engine/displacement tokens, `(…)` suffixes, drivetrain names like `4MATIC`, `xDrive`) and (b) explicit `data/model-overrides.csv` rows when a rule would be risky. Prefer rules only for patterns that repeat across many models.
- **Decision to respect** (`AGENTS.md`): BMW and Mercedes-Benz are not grouped into series/classes because variants differ in weight. Do not merge `320d`, `C 200` etc. into families. Only strip genuine noise (drivetrain suffixes, parenthesised trim text) after checking it does not hide weight differences; if unsure, leave it and note it in the PR.
- Add a test in `test/normalize.test.ts` for every new rule (project convention), with real examples from the list above.
- Compare `min`/`max` spread of mass within merged models before and after to confirm merging did not combine very different cars; report the biggest changes in the PR.

## Acceptance criteria

- [ ] Each example above maps to one clean model name (or is documented as intentionally unchanged).
- [ ] Every new rule has a test.
- [ ] Number of models in the catalog drops, total vehicles stay equal (except explicit exclusions).
- [ ] `npm run check` passes.

## Out of scope

- Family grouping for BMW/Mercedes.
- Recovering Mercedes with a missing name (016).

## How to verify

```sh
npm run check
npm run download && npm run build
npm run report        # if spec 004 is done; compare model count and unmapped share
```

## Depends on

004 (preferred); 014 (so curated names do not conflict with new rules).
