# 021 – Handle transient GitHub Actions failures

## Status

done

## Problem / motivation

Several demo deployments report a missing `github-pages` artifact immediately after a successful upload. The artifact is visible later in the run's artifact list. A separate run failed when the Traficom connection timed out.

## Scope and approach

Run the demo build and deployment as separate jobs. Before deploying, check that GitHub lists exactly the artifact ID returned by the build. Bound the wait and fail with the artifact ID if the lookup never succeeds. Retry Traficom requests up to three attempts for connection errors, request timeouts and transient server responses.

## Acceptance criteria

- The deploy job starts after the build job completes and invokes the Pages deployment only after the uploaded artifact is listed.
- An artifact that remains absent causes a bounded failure.
- A transient Traficom request failure gets another attempt. A permanent HTTP error fails immediately.

## How to verify

Run `npm run check` and validate the workflow with `actionlint`. Simulate an empty artifact list followed by the expected ID, an artifact that stays missing, and transient and permanent Traficom failures. Check the first deployment on `main` for the live upload and deployment handoff.

## Depends on

005, 006
