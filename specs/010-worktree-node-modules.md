# 010 – Avoid reinstalling `node_modules` in every worktree

## Status

done

## Problem / motivation

The `session.create` script in `.github/github-app.yml` runs `npm ci` in every new worktree. That downloads and unpacks the same packages every time. On macOS a copy-on-write copy (`cp -c`, APFS clone) of the main checkout's `node_modules` is nearly instant and uses no extra disk.

## Scope and approach

- Replace the `npm ci` session step in `.github/github-app.yml` with a script such as `scripts/worktree-setup.sh`. Write a stamp inside `node_modules/` after a successful install or copy so a separate `npm ci` clears it. Include the manifest and lockfile, exact Node and npm versions, platform/architecture, and install options such as omitting dev dependencies.
- Reuse a worktree's existing install only when its completion stamp matches those inputs. Use the main checkout as a copy source only when its install has a matching stamp. The first run against an unstamped main checkout uses `npm ci`.
- Find the main checkout with `git worktree list --porcelain`. Try `cp -cR` on macOS or `cp -a --reflink=auto` on Linux. Stage the copy and discard partial output before falling back to `npm ci` if copying fails. A failed install exits non-zero without a completion stamp.
- Print whether setup reused, copied, or installed dependencies. Keep each worktree's dependencies independent.
- Document the behavior in `AGENTS.md` Useful facts.

## Acceptance criteria

- [x] A new worktree with compatible inputs copies the main checkout's completed install and passes typecheck and tests.
- [x] A changed lockfile refreshes an existing worktree install. A missing stamp, incompatible source, or failed copy uses `npm ci`.
- [x] Re-running setup with matching inputs reuses the completed install.

## Out of scope

- Sharing `dist/` and `.cache/` (spec 009).
- Symlinking `node_modules` (breaks tools that resolve real paths and lets one worktree modify another).

## How to verify

```sh
# Run setup in the main checkout first to record a complete install.
bash scripts/worktree-setup.sh      # in a fresh compatible worktree: copy
npm run typecheck && npm test
bash scripts/worktree-setup.sh      # reuse
# Switch a scratch worktree to a valid different manifest/lockfile pair and rerun: npm ci.
```

## Depends on

None.
