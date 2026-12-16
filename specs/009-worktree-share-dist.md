# 009 – Share `dist/` into new worktrees

## Status

todo

## Problem / motivation

Each new agent worktree starts without `dist/` (git-ignored), so work that needs `dist/catalog.json` or `dist/unmapped.csv` (curation, `npm run report`, `npm run site`, demo) first needs a ~1 min build and the 206 MB zip in `.cache/`. Copying the built files from the main checkout is much faster.

## Scope and approach

- List `dist/` in `.worktreeinclude` (it may already list `.cache/` for the Traficom zip – extend the existing file; do not replace it).
- If the `session.create` script in `.github/github-app.yml` already copies or links the cache, handle `dist/` the same way; otherwise add a step that copies `dist/` from the main checkout when it exists and is not already present.
- **Staleness:** `dist/` is derived from `src/`, `data/`, `scripts/` and the register snapshot. A copied `dist/` can be out of date. Add a small marker so tools can tell: `scripts/build.ts` writes `dist/build-info.json` with a hash of `src/**`, `data/*.csv`, `scripts/build.ts` and `.cache/source.json`; a helper (`npm run build:if-stale`) rebuilds only when the stored hash differs from the current one. Document that any change to those inputs requires `npm run build` before relying on `dist/`.
- Update `AGENTS.md` Useful facts with the rule: a copied `dist/` is a convenience; rerun the build when data or code that affects output changes.

## Acceptance criteria

- [ ] A fresh worktree gets `dist/` from the main checkout when it exists there, without errors when it does not.
- [ ] `npm run build:if-stale` rebuilds when inputs changed and exits quickly when they did not (state which in its output).
- [ ] Hash logic is unit-tested with a small fixture directory.
- [ ] `AGENTS.md` documents the staleness rule.

## Out of scope

- Sharing `node_modules` (spec 010).
- Committing `dist/` or the zip. Large files stay git-ignored.

## How to verify

```sh
npm run check
npm run build && npm run build:if-stale    # second call: "up to date"
touch data/make-aliases.csv && echo >> data/make-aliases.csv   # change an input, then:
npm run build:if-stale                     # rebuilds (restore the file afterwards)
```

Create a new worktree and check that `dist/` and `.cache/` appear.

## Depends on

None. Coordinate with the existing worktree-include change (`.worktreeinclude`, `.github/github-app.yml`): build on it, do not duplicate it.
