# 027 – Share the Traficom snapshot cache

## Status

done

## Problem / motivation

The catalog and Pages workflows use an archive cache keyed by workflow run ID, so a warm run can skip the Traficom download and still upload a duplicate archive. The npm release workflow uses a separate cache keyed by snapshot.

## Scope and approach

- Use the shared catalog build action for the catalog, Pages, and npm release workflows.
- Restore the latest shared archive, with the old release and catalog caches as fallbacks. Full builds check freshness with the existing downloader in `scripts/download.ts`.
- Save verified snapshots on `main` once per snapshot key after the catalog sanity check. Cached PR catalog builds restore the archive without contacting Traficom.

## Acceptance criteria

- [x] All three workflows use one archive cache on `main`.
- [x] When the latest shared entry matches Traficom's validators, full builds skip the archive download and cache upload.
- [x] A changed or missing snapshot still downloads and passes the catalog checks before the cache is saved.
- [x] Cached PR builds can read both the shared cache and the previous catalog cache.

## How to verify

Run `npm run check`. In GitHub Actions, after a successful full build on `main` has saved the shared snapshot, the next full run should show `Cached` in the Traficom check and skip the cache save. Check this across the catalog, Pages, and npm release workflows.

## Depends on

011, 023.
