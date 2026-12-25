# 049 – Preview pending npm releases

## Status

done

## Problem / motivation

Before requesting an immediate release, maintainers need to see everything that would ship in the batch. They also need to know why the next weekly run would publish, skip, repair metadata or stop for review. The current dry run prints a version decision but leaves the supporting changes scattered through logs.

## Scope and approach

- Use the plan from [047](047-release-schedule.md) and [048](048-package-changes.md) in `scripts/release.ts`. Render that decision in the CLI and the GitHub Actions job summary through `GITHUB_STEP_SUMMARY`. Keep the existing machine-readable job outputs separate from display text.
- Show the package, verified baseline version and commit, candidate ref and commit, snapshot date, changed package categories and data hash comparison. List pending commits with PR links where available. Distinguish commits that affect the bump from accompanying maintenance and documentation.
- For a proposed release, show the version, bump and reason, then reuse the grouped [release notes](030-group-github-release-notes.md). For other outcomes describe the reason and any action needed. Show unavailable inputs explicitly and preserve a failing exit status for errors.
- Use the same summary on scheduled and manual runs. State whether the current invocation permits writes. Explain that a later publish request recalculates the plan against current `main`, the latest registry baseline and the current snapshot.
- Document the manual preview and local `--dry-run` in [RELEASING.md](../RELEASING.md#automated-releases). Include a mixed batch and a skipped release as examples.

## Acceptance criteria

- [x] A maintainer can see all pending changes, the proposed version and the reason for the highest bump in one summary. Data-only batches with no commits still show the snapshot and patch reason.
- [x] Fixtures cover a mixed batch, unchanged content, an unclassified change, a missing baseline, disabled publication, metadata repair and an invalid comparison. No version is invented for a skipped, blocked or repair-only plan.
- [x] The same inputs produce the same decision in preview and publication. A preview of an eligible batch clearly states that it will make no changes. Mock services observe zero npm, tag or GitHub Release writes.
- [x] Tests cover missing summary paths, long lists and Markdown-sensitive commit subjects. Escape untrusted text, keep the summary bounded and point to the full comparison when truncating. Exclude credentials, environment dumps and raw registry responses.
- [x] Preview preserves the existing publication gates, workflow outputs and failure status. A preview run cannot authorize a later publish.

## Out of scope

PR comments, notifications, a hosted dashboard, new approval requirements, publishing from a saved preview or changes to release eligibility.

## How to verify

```sh
node --test test/release.test.ts
npm run check
npm run build:if-stale
npm run package:stage
node scripts/release.ts --dry-run --fixture
```

Use a clean commit and the cached register for staging. In tests, direct the job summary to a temporary file and compare its content with the CLI decision. Inspect the rendered Markdown for a mixed batch, a skip and a blocked plan. Use mocked services for all write paths.

## Depends on

Required 030, 047 and 048.
