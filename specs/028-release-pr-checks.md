# 028 – Run lightweight release PR checks

## Status

done

## Problem / motivation

Release-tooling PRs run the full npm release plan, duplicating project checks and rebuilding the catalog even when the PR only changes release logic or workflow wiring.

## Scope and approach

- On the existing npm release PR triggers, run the release and downloader unit tests directly with Node and validate the release workflow with actionlint.
- Keep the full release plan on pushes to `main`, weekly runs, and manual dispatches. Put PR checks in separate concurrency groups so they can run alongside full release workflows.
- Document how to dispatch a full dry run on a PR branch. Package-related PRs still use the Build catalog workflow for the existing tarball smoke test.

## Acceptance criteria

- [x] Matching PRs run the unit tests and workflow lint without contacting Traficom, building the catalog, or staging a package in the npm release workflow.
- [x] Pushes to `main`, weekly runs, and manual dispatches still run the full plan with the shared archive cache.
- [x] The full plan can run on a PR branch via manual dispatch, and publishing requires an enabled run on `main`.

## How to verify

Run `npm run check` and `actionlint .github/workflows/release.yml`. On a matching pull request, confirm that GitHub Actions runs `pr-checks` and skips `plan` and `publish`.

## Depends on

020, 027.
