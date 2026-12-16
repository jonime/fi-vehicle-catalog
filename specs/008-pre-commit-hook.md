# 008 – Optional pre-commit hook

## Status

todo

## Problem / motivation

Typecheck and test failures are only found after pushing or when someone remembers to run them. A local hook can catch them before a commit. It must stay optional so agents and CI-only contributors are not blocked.

## Scope and approach

- Prefer a dependency-free approach: a committed `.githooks/pre-commit` shell script that runs `npm run check` (spec 001) and a script `"hooks:install": "git config core.hooksPath .githooks"`. Do not install it automatically (no `prepare` script), so `npm ci` in CI and worktrees is unaffected.
- The hook exits 0 immediately when `SKIP_HOOKS=1` is set.
- Run only fast checks: `npm run check` (which includes `format:check` once spec 007 is done). No download or build.
- Document in `README.md` (Usage) and `AGENTS.md` Conventions: opt-in, how to install, how to skip.

## Acceptance criteria

- [ ] `.githooks/pre-commit` is executable, runs `npm run check`, and blocks the commit on failure.
- [ ] `npm run hooks:install` enables it; nothing is enabled by default.
- [ ] `SKIP_HOOKS=1 git commit …` bypasses it.
- [ ] Documented.

## Out of scope

- husky / lint-staged or other dependencies.
- Commit-message rules.

## How to verify

```sh
npm run hooks:install
# introduce a type error, then:
git commit -am test                # must fail
SKIP_HOOKS=1 git commit -am test   # must pass; reset afterwards
npm run check
```

## Depends on

001; 007 (optional – the hook then also checks formatting through `check`).
