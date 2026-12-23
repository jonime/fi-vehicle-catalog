# 046 – Separate release planning from publishing

## Status

todo

## Problem / motivation

`scripts/release.ts` combines commit parsing and version decisions with npm, Git and GitHub operations. When planning rules and publishing operations need independent changes, reviewers should be able to check either in isolation.

Complete [047](047-release-schedule.md) and [048](048-package-changes.md) first. **Start when** a subsequent change to planning or publishing would benefit from that separation. Record the motivating change in the PR and implement it separately. Until then, leave this refactor queued.

## Scope and approach

- Keep `scripts/release.ts` as the CLI. It reads arguments and environment variables, checks the staged commit, coordinates the steps and writes workflow outputs.
- Move commit parsing, `decideRelease` and `releaseNotes` to `scripts/release/plan.ts`. Give these functions all inputs explicitly. Keep the module independent of environment variables, subprocesses, clock, files and network.
- Put registry reads, tarball publication and verification in `scripts/release/registry.ts`. Put Git history, tag and GitHub Release operations in `scripts/release/github.ts`. Keep baseline checks and repair decisions testable with fake services. Share manifest types without importing the CLI. Importing any module must be safe in offline tests.
- Update `test/release.test.ts` to exercise the extracted functions directly. Add `scripts/release/**` to the PR path filters in `.github/workflows/release.yml`. Ensure the root typecheck covers the nested modules and keep the lightweight release tests runnable without installing dependencies.
- Update [RELEASING.md](../RELEASING.md#automated-releases) with the module responsibilities and offline verification procedure.

## Acceptance criteria

- [ ] The same inputs preserve the schedule and manual gates from 047, the package comparison from 048 and any existing preview output. They produce identical bump, version, reason and release notes for no change, data-only changes, mixed commits and breaking changes before and after 1.0.
- [ ] The CLI preserves `--dry-run`, `--dry-run --fixture` and `--publish`, existing environment names, exit behavior and the `actionable=true` output for a release or metadata repair. A dry run performs no publication or metadata writes.
- [ ] Tests with fake services cover invalid baselines, a stale main commit, a disabled release, successful publication of the smoke-tested tarball, delayed registry visibility, timeout and repair without republication. Keep the 20-minute verification window and owner-controlled publication gate.
- [ ] A change confined to a nested release module triggers the release PR checks. The workflow retains its existing permissions, CLI invocations and publish conditions.

## Out of scope

Changing version policy, release note wording, credentials, workflow schedules, registry settings or publication permissions. No live release is part of verification.

## How to verify

Run the offline tests, then use a clean commit with the cached register for the fixture. Compare the fixture decision with the original CLI on the same inputs.

```sh
node --test test/release.test.ts test/download.test.ts
npm run check
npm run build:if-stale
npm run package:stage
node scripts/release.ts --dry-run --fixture
```

Confirm the fixture feature moves the bootstrap version from `0.1.0` to `0.2.0`. Verify the nested path filter and check the release workflow with the existing actionlint job. Use mocks for all publication and repair scenarios.

## Depends on

Required 030, 047 and 048. Recommended 045.
