# Wait for npm registry verification

## Status

done

## Problem / motivation

npm can accept a publish and make the tarball available minutes later. The previous verification loop waited only a few seconds. A successful upload could therefore end with a failed job and missing GitHub release metadata.

## Scope and approach

Poll for the candidate version and npm latest for up to 20 minutes after the publish command returns. A version or tarball that is still unavailable can be retried. Verify the manifest before recording GitHub release metadata and give the publish job time for both the wait and its other steps.

## Acceptance criteria

- [x] A delayed tarball or latest tag can become available within the wait.
- [x] A conflicting manifest fails immediately.
- [x] A registry timeout leaves GitHub metadata creation pending and reports the version to check.
- [x] Verification uses registry reads after the single publish attempt.

## Out of scope

- Changing Trusted Publishing or the GitHub Actions enablement variable.

## How to verify

Run `npm run check` and validate `.github/workflows/release.yml` with actionlint. The release tests simulate registry delays, a manifest conflict, and a timeout.

## Depends on

- [020](020-automatic-release.md)
