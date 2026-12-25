# 047 – Batch npm releases weekly and allow an immediate release

## Status

done

## Problem / motivation

[020](020-automatic-release.md) and [028](028-release-pr-checks.md) run full release planning on every push to `main`. Several qualifying merges can produce several npm versions in a day. Give consumers a predictable weekly release while retaining a way to ship urgent fixes.

## Scope and approach

Change `.github/workflows/release.yml` to separate validation from publication. Keep the existing Monday schedule and add a manual `mode` choice with `preview` as the default and `publish` as the explicit alternative.

| Event                            | Behavior                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Pull request                     | Keep the lightweight checks from 028 and the existing catalog PR checks.                                     |
| Push to `main`                   | Keep validation in the Build catalog workflow. Remove the release workflow's push trigger.                   |
| Monday at 07:00 UTC              | Check for a fresh Traficom snapshot and evaluate the full batch on current `main`. Publish once if eligible. |
| Manual preview on any branch     | Build, verify and show the plan with read-only permissions.                                                  |
| Manual publish on current `main` | Evaluate the same batch immediately, including any pending data update.                                      |
| Manual publish on another ref    | Reject the request before any write.                                                                         |

- Keep the npm `latest` manifest and matching GitHub metadata as the baseline. Use all changes since its source commit and apply the highest eligible bump once. An immediate release includes all eligible pending changes. The next scheduled run starts from that new baseline.
- Require an eligible event, `NPM_RELEASE_ENABLED=true`, current `main`, an approved package and a verified actionable plan for publication or metadata repair. Enforce the event and manual choice at the artifact upload and publish jobs and in `scripts/release.ts`. Preserve the existing baseline checks, tarball smoke tests, provenance and current-head recheck.
- Serialize scheduled and manual publication. Give previews a separate concurrency group so they cannot displace pending publication. Preserve repair of missing GitHub metadata without republishing a version.
- Update [RELEASING.md](../RELEASING.md#automated-releases) and [CONTRIBUTING.md](../CONTRIBUTING.md#submit-a-pull-request) with the schedule, manual choices, batch contents and recovery steps. Explain how the owner can pause publishing with the existing variable.

## Acceptance criteria

- [x] Tests cover every event above, omitted manual input, disabled publication, stale heads and failed validation. Only the publish job can obtain write and OIDC permissions. Preview cannot publish, tag, create a release or repair metadata.
- [x] Starting at `0.6.0`, a package feature, a fix and documentation changes produce one `0.7.0` release. Repeating the run with identical inputs produces no new version.
- [x] A new Traficom snapshot alone can produce a patch. An unchanged week produces no release. A manual release followed by the weekly run cannot publish the same changes twice.
- [x] Offline tests cover overlapping requests and recovery after npm publication succeeds but GitHub metadata creation fails. An invalid baseline blocks publication.

## Out of scope

Changing bump rules, selecting individual commits for a hotfix, changing Pages deployment, enabling publication or performing a live release. [048](048-package-changes.md) adds package comparisons and [049](049-release-preview.md) improves the preview.

## How to verify

```sh
node --test test/release.test.ts test/download.test.ts
npm run check
npm run build:if-stale
npm run package:stage
node scripts/release.ts --dry-run --fixture
```

Use a clean commit and the cached register for staging. Run the workflow's actionlint check. Exercise the event matrix with mocked GitHub and npm services, including a preview of an actionable plan. Verify that simulated writes occur only for eligible publish requests.

## Depends on

Required 020, 028 and 029.
