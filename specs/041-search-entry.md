# 041 – Compile the public search entry point from TypeScript

## Status

todo

## Problem / motivation

[scripts/package.ts](../scripts/package.ts) writes the public search wrapper and its declaration as separate strings. A signature change can leave consumers with types that disagree with the JavaScript they receive.

## Scope and approach

Move the wrapper to `src/search-entry.ts` and include it in [tsconfig.package.json](../tsconfig.package.json). Export the existing options and result types and keep the public `createVehicleSearch(options?)` signature. Continue accepting a caller-supplied selector only in the internal implementation used by the demo and tests.

Use the existing catalog loader pattern to keep the root typecheck independent of generated data. One approach is a typed selector module declaration under `src/` and a small staged module that imports `../data/selector.json` with the JSON import attribute. Keep the selector import exclusive to the search entry point. Have TypeScript emit the wrapper and its declaration. Ensure public declarations resolve in an isolated install.

Update the staged file list and [tarball checks](../scripts/package-smoke.ts) for any private module added. Preserve the existing package exports and selector path. If 036 has landed, add the new source files to its full PR checks. Otherwise, add them to the path list in 036.

## Acceptance criteria

- [ ] A fresh checkout passes `npm run check` without `dist/` or `dist-pkg/`. Package staging produces both `client/search-entry.js` and `client/search-entry.d.ts` from the TypeScript source.
- [ ] A packed Node.js consumer typechecks and runs default, family and hybrid searches. The options and result types remain importable from `fi-vehicle-catalog/search`.
- [ ] The client-only Vite build excludes the selector. The search-only build excludes the catalog index and make files and sends no requests while typing.
- [ ] Compare raw and gzip sizes for the selector and search fixtures before and after on the same data and Vite version. Explain any increase in the PR.

## Out of scope

New exports, runtime dependencies, changes to search behavior or changes to the selector schema.

## How to verify

Use a clean implementation commit and the cached register. The browser smoke script runs the Node.js consumer checks on the same tarball.

```sh
npm run check
npm run build:if-stale
npm run package:stage
npm pack --dry-run ./dist-pkg
npm run package:smoke:browser
```

Inspect the emitted declaration and packed file list for missing types, generated build paths or accidental extra data.

## Depends on

Required 034. Recommended 036 and 037.
