# 009 – Copy catalog build outputs into new worktrees

## Status

todo

## Problem / motivation

Each new agent worktree starts without `dist/` (git-ignored), so curation, reporting, and the demo first need a ~1 min build and the 206 MB zip in `.cache/`. Copying the catalog and worklist from the main checkout can avoid that rebuild.

## Scope and approach

- Add `dist/catalog.json`, `dist/unmapped.csv`, and `dist/build-info.json` to `.worktreeinclude` alongside the existing cache entries. Extend the `session.create` copy in `.github/github-app.yml` to cover the same outputs where needed. Copy a complete set when available and preserve outputs already generated in the worktree.
- Have `scripts/build.ts` write `dist/build-info.json` after a successful build. Fingerprint the build code, mapping CSVs, lockfile, effective `MIN_YEAR` and `MIN_VEHICLES`, and the cached archive contents. Include source metadata because it appears in the output.
- Add `npm run build:if-stale`. Require the marker and both catalog outputs to reuse a build. Rebuild when any required file is missing or inputs differ. Invalidate the old marker before a rebuild so a failed run cannot certify stale or partial output. If the cached input is absent, tell the user to run `npm run download`.
- Document in `AGENTS.md` that `build:if-stale` checks the local snapshot. Run `npm run download` to check for a new snapshot. Generate `dist/data/` separately with `npm run split` or `npm run site`.

## Acceptance criteria

- [ ] A fresh worktree can reuse a complete catalog build from the main checkout. Setup succeeds when the main checkout has no complete build.
- [ ] `npm run build:if-stale` reports a cache hit on matching inputs and rebuilds when inputs differ or an output is missing.
- [ ] Hash logic is unit-tested with a small fixture directory.
- [ ] `AGENTS.md` documents the staleness rule.

## Out of scope

- Sharing `node_modules` (spec 010) or split/site/package output.
- Committing `dist/` or the zip. Large files stay git-ignored.

## How to verify

```sh
npm run typecheck && npm test
npm run build && npm run build:if-stale    # second call: "up to date"
# In a scratch worktree, change MIN_YEAR or remove an output and rerun build:if-stale.
```

Create a new worktree and check that `dist/` and `.cache/` appear.

## Depends on

None. Coordinate with the existing worktree-include change (`.worktreeinclude`, `.github/github-app.yml`): build on it, do not duplicate it.
