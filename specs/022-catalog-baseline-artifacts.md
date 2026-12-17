# 022 – Compare PR catalog reports with main artifacts

## Status

done

## Problem / motivation

The catalog report from 012 shows the proposed values. Curation reviewers also need to see how those values change relative to the PR base.

## Scope and approach

- Run Build catalog on every push to `main`, including docs-only pushes. Successful push, scheduled, and manual builds on `main` upload a compact JSON report with the commit SHA, Traficom ZIP SHA-256, effective build settings, and schema version.
- When a PR builds a catalog, look for a report from Build catalog on its exact base commit with the same archive digest. Validate the report's provenance and compatibility before showing the base and proposed metrics with their deltas. Share deltas use percentage points.
- Keep the proposed metrics and explain any missing or incompatible baseline. The existing cache-miss notice still applies when a PR has no archive to build. Use the job summary for fork PRs and update the existing bot comment on same-repository PRs.

## How to verify

Run `npm run check`. Verify that a PR report shows deltas with a compatible fixture, and keeps the proposed metrics when the artifact is missing or its commit, archive, settings, or schema differ. After this workflow first runs on `main`, verify the uploaded report and compare it from a catalog-changing PR targeting that commit.

## Depends on

004, 012.
