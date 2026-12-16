# 003 – Validator for `data/*.csv` inside `npm test`

## Status

todo

## Problem / motivation

The mapping tables in `data/` are hand-edited. Mistakes (wrong header, duplicate key, a comma in a value, an alias that points to an excluded make) silently change or break the build output, and the curation specs (013–015) will make many edits.

## Scope and approach

Add `test/data.test.ts` and share the CSV parsing logic with `loadMappings` in `src/normalize.ts`. Preserve the header and original row numbers for validation before converting rows to maps.

- Validate the exact headers of all four files.
  - `make-aliases.csv` uses `key,make`.
  - `model-overrides.csv` uses `make,key,model`.
  - `excluded-makes.csv` uses `make,reason`.
  - `model-rules.csv` uses `make,pattern,replacement,targetMake`.
- Require the expected number of fields and no quote characters. Preserve leading and trailing spaces in model rule patterns and replacements because they can affect the rewrite. Require trimmed values in the other fields. Allow empty `replacement` and `targetMake` fields. An empty replacement deletes the matched text and an empty target keeps the current make.
- Reject duplicate alias keys, override `(make,key)` pairs, and excluded make names. Compile each rule pattern with the same flags as the runtime and preserve rule order. Multiple rules for a make are valid.
- Validate keys with the existing helpers. `makeKey` keeps letters and digits, while `modelKey` preserves punctuation such as the `+` in `QASHQAI+2`.
- Reject excluded makes as alias targets, override makes, or rule targets. A make may be absent from the alias table. Check for a conflicting alias when a make name normalizes to a key listed there.
- Name the file and line in every validation failure.

## Acceptance criteria

- [ ] `npm test` runs the data validation and passes on the current data.
- [ ] In-memory fixtures cover invalid headers, row shapes, keys, duplicates, references, and regexes. Valid fixtures cover empty rule fields, significant rule whitespace, and ordered rewrites.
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

None.
