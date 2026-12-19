# 023 – Reuse the Traficom archive in npm releases

## Status

done

## Problem / motivation

Each npm release run downloads the full Traficom archive on a fresh runner, even when the register snapshot is unchanged.

## Scope and approach

- Restore the latest npm release archive and source metadata from the GitHub Actions cache.
- Use a Traficom HEAD request to verify the cached snapshot against the ETag when available, or against Last-Modified and size. Download on a miss, a change, or missing validators.
- Save verified snapshots on `main` under a stable key derived from the downloaded archive's validators and size. Keep the release build and package checks on every run.

## Acceptance criteria

- [x] An unchanged cached snapshot needs only a HEAD request to Traficom.
- [x] A same-size snapshot with a changed validator triggers a GET.
- [x] A failed or truncated download leaves the prior archive and its metadata intact.
- [x] Archive cache metadata stays out of the published catalog source fields.

## How to verify

Run `npm run check`. The downloader tests mock Traficom responses for unchanged and changed snapshots, missing validators, and failed downloads. In GitHub Actions, a successful release plan on `main` populates the cache. A subsequent run with the same snapshot should log `Cached` in the Traficom step and skip the cache save.

## Depends on

020, 021.
