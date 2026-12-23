# 045 – Extend strict TypeScript checks to scripts and data parsers

## Status

todo

## Problem / motivation

[037](037-typescript-checks.md) checks indexed reads and optional properties in the published package. The code that builds the data still assumes, for example, that a mapping file exists, that a parsed row has all its columns and that a nonempty measurement array has a first value. The compiler should distinguish validated input from a value that might be missing.

## Scope and approach

1. Add a no-emit `tsconfig.tooling.json` extending `tsconfig.json`. Include `src/**/*.ts` and `scripts/**/*.ts` so new subdirectories are covered. Enable `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Keep the root check for tests and demo code and the existing package declaration build.
2. Start with `src/normalize.ts`, `src/catalog.ts`, `src/report.ts` and `src/sanity.ts`. Check required fields at the input boundary and use the validated shape downstream. Keep valid empty rule replacements, omitted optional fields and absent measurements distinct. Preserve file and line diagnostics for bad mapping rows.
3. Review the remaining script errors by caller. Check command results, version components and archive or tarball lists before use. Preserve existing retry, cache miss and release decisions. Cover newly handled failure paths with small fixtures in `test/`.
4. Add the check to `npm run typecheck` in `package.json`. Include the new config in the PR paths in `.github/workflows/build-catalog.yml`, the full build paths in `scripts/catalog-pr-mode.sh` and the matching cases in `test/catalog-pr-mode.test.ts`. Document coverage in [CONTRIBUTING.md](../CONTRIBUTING.md#set-up-the-repository).

## Acceptance criteria

- [ ] `npm run check` enforces both options across source and scripts without a catalog, generated package or network access. A PR changing only the new config selects the full catalog check.
- [ ] Tests cover missing required mapping input, a short row, a valid blank replacement, a missing optional field and a group with no usable values for a measurement. Invalid input produces an actionable error. Missing measurements stay absent.
- [ ] The migration uses validated types or local guards. No blanket casts, new unchecked non-null assertions, suppression comments or file exclusions hide errors.
- [ ] On identical inputs, catalog entries, the worklist, selector and packaged data hash match the baseline. The package still emits working JavaScript and declarations.

## Out of scope

Applying the two options to tests, demos or the React example, reorganizing release code, changing normalization policy, adding dependencies or changing the public API.

## How to verify

Run `npm run check` before generating files. Temporarily assign an unchecked array element to a required string in a script and set an optional string property to explicit `undefined` in a parser. Confirm the tooling check rejects both and remove the probes.

On clean commits before and after the change, use the same cached archive, mapping tables and thresholds.

```sh
npm run check
npm run build
npm run sanity
npm run package:stage
npm run package:smoke
```

Compare `makes` in `dist/catalog.json`, `dist/unmapped.csv`, `dist/data/selector.json` and `dataHash` in `dist-pkg/data-manifest.json`. Exclude timestamps and source commit identifiers from the comparison.

## Depends on

Required 036 and 037.
