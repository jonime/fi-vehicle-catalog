# 037 – Tighten TypeScript checks for the package

## Status

todo

## Problem / motivation

The repository uses strict TypeScript, but indexed reads can still silently produce `undefined`. The client and search already pass stricter checks. Enabling all of them across scripts, parsers and tests at once would mix many unrelated changes into one review.

## Scope and approach

1. Enable `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` and `noImplicitReturns` in [tsconfig.json](../tsconfig.json). Give `cachedSnapshot()` in `scripts/download.ts` an explicit `undefined` return on a cache miss. Preserve error handling.
2. Enable `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` in [tsconfig.package.json](../tsconfig.package.json) for the published TypeScript source.
3. Extend `npm run typecheck` in [package.json](../package.json) to run both the root check and `tsc -p tsconfig.package.json --noEmit`. Keep the emitting package stage unchanged. Explain the two checks in [CONTRIBUTING.md](../CONTRIBUTING.md#set-up-the-repository) and defer wider adoption to follow-up work.

## Acceptance criteria

- [ ] `npm run check` enforces both configurations without a built catalog or generated files.
- [ ] A temporary unsafe indexed read in package source fails the package check. An unused local in a script fails the root check. Remove both probes before committing.
- [ ] Download cache tests still cover reuse and invalidation. The staged package still emits JavaScript and declarations and passes the consumer smoke test.
- [ ] No blanket type assertions, suppression comments, new dependencies or public API changes are needed.

## Out of scope

Migrating every script and test to stricter indexed access, changing the example app's compiler settings or introducing a linter.

## How to verify

Run the fast check first. Run the package checks on a clean implementation commit with the cached register available.

```sh
npm run check
npm run build:if-stale
npm run package:stage
npm run package:smoke
```

## Depends on

Required 001 and 034. Recommended 036.
