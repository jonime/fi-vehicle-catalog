# 010 – Avoid reinstalling `node_modules` in every worktree

## Status

todo

## Problem / motivation

The `session.create` script in `.github/github-app.yml` runs `npm ci` in every new worktree. That downloads and unpacks the same packages every time. On macOS a copy-on-write copy (`cp -c`, APFS clone) of the main checkout's `node_modules` is nearly instant and uses no extra disk.

## Scope and approach

- Replace the single `npm ci` step in `.github/github-app.yml` with a script (e.g. `scripts/worktree-setup.sh`) that:
  1. finds the main checkout (`git worktree list --porcelain`, first entry);
  2. if the main checkout has `node_modules/` **and** its `package-lock.json` is identical to the worktree's (`cmp -s`), clones it with `cp -cR` (macOS) or `cp -a --reflink=auto` (Linux);
  3. otherwise runs `npm ci`.
- The script must be idempotent (skip when `node_modules/` already exists), exit non-zero on failure, and print which path it took.
- Document the behavior in `AGENTS.md` Useful facts.

## Acceptance criteria

- [ ] New worktree with an unchanged lockfile gets `node_modules/` without running `npm ci`, and `npm run check` passes there.
- [ ] Different lockfile (or no main `node_modules/`) falls back to `npm ci`.
- [ ] Re-running the script changes nothing.

## Out of scope

- Sharing `dist/` and `.cache/` (spec 009).
- Symlinking `node_modules` (breaks tools that resolve real paths and lets one worktree modify another).

## How to verify

```sh
bash scripts/worktree-setup.sh      # in a fresh worktree: "cloned node_modules"
npm run check
# change package-lock.json in a scratch worktree, rerun: "running npm ci"
```

## Depends on

None.
