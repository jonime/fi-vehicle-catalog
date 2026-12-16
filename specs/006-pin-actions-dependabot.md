# 006 – Pin GitHub Actions and add Dependabot

## Status

done

## Problem / motivation

Workflows use mutable tags (`actions/checkout@v4`, `actions/cache@v4`, …). A moved tag changes what runs in CI, and nothing proposes updates for npm packages or actions.

## Scope and approach

- Pin external actions and reusable workflows to a full commit SHA with the version in a trailing comment, e.g. `actions/checkout@<sha> # v4.x.y`. Apply this to workflows and composite actions. Local references such as `./.github/actions/build-catalog` use the checked-out revision. Look up external SHAs with `gh api repos/<owner>/<repo>/git/ref/tags/<tag>` (resolve annotated tags to the commit).
- Add `.github/dependabot.yml` with two ecosystems, both weekly:
  - `npm` at `/` (group minor and patch updates into one PR);
  - `github-actions` at `/` (group updates into one PR).
- Note in `AGENTS.md` Useful facts that Actions are SHA-pinned and Dependabot updates them.

## Acceptance criteria

- [x] Each external action or reusable workflow reference has a 40-character commit SHA and version comment. Local checkout-relative references work.
- [x] `.github/dependabot.yml` is valid and covers `npm` and `github-actions`.
- [x] Workflows still use the same major versions as before.

## Out of scope

- Upgrading actions to newer majors.
- Running `npm audit` (spec 019).

## How to verify

```sh
rg -n 'uses:' .github
npm run typecheck && npm test
```

Workflows run for real only on GitHub; check that the first PR run is green.

## Depends on

None.
