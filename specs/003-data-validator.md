# 003 – Validator for `data/*.csv` inside `npm test`

## Status

todo

## Problem / motivation

The mapping tables in `data/` are hand-edited. Mistakes (wrong header, duplicate key, a comma in a value, an alias that points to an excluded make) silently change or break the build output, and the curation specs (013–015) will make many edits.

## Scope and approach

Add `test/data.test.ts` (`node --test`) that reads `data/*.csv` using the same loading code as `src/` (reuse the loader from `src/normalize.ts` / `src/catalog.ts` where possible; do not duplicate parsing rules) and checks:

- Header rows are exactly: `make-aliases.csv` → `key,make`; `model-overrides.csv` → `make,key,model`; `excluded-makes.csv` → `make,reason`.
- Every row has exactly the header's number of fields (no commas or quotes inside values), no empty fields, no leading/trailing whitespace.
- No duplicate keys: alias `key`; override `(make,key)`; excluded `make`.
- Alias and override keys equal `makeKey(...)` / `modelKey(...)` of themselves (already normalized: upper-case, no accents or punctuation) – use the existing helpers.
- No canonical make in `make-aliases.csv` (the `make` column) or in `model-overrides.csv` appears in `excluded-makes.csv`.
- Every `make` in `model-overrides.csv` is a canonical make that appears in `make-aliases.csv`'s `make` column, or equals its own display form (state the rule you choose in the test).
- Failure messages name the file and line number.

## Acceptance criteria

- [ ] `npm test` runs the data validation and passes on the current data.
- [ ] Each rule above has a negative test (feed an invalid in-memory CSV string to the validation function; export the pure function from `src/` for this) so the rules themselves are tested.
- [ ] `AGENTS.md` Conventions mentions that `npm test` validates `data/`.

## Out of scope

- Validating against the real register (needs the 200 MB zip; see 005 and 012).
- Changing the CSV format (still plain, comma separated, no quoting).

## How to verify

```sh
npm run typecheck && npm test
# Then break a row in data/make-aliases.csv (duplicate a key) and confirm npm test fails with file and line.
```

## Depends on

001 (uses `npm run check` in the instructions; not a hard blocker).
