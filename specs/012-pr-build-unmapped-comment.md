# 012 – Real build on PRs touching `data/**` or `src/**`, with unmapped count as a PR comment

## Status

todo

## Problem / motivation

Pull requests currently run only typecheck and tests (`build-catalog.yml` skips download and build on PRs). A curation or normalization PR can change the output a lot, and the reviewer cannot see by how much without building locally.

## Scope and approach

- Preserve the existing PR checks for changes under `src/**`, `data/**`, `scripts/**`, `test/**`, and `package*.json`. Select the additional build mode only for PRs that touch `src/**` or `data/**`.
- Add a `cached-pr` mode to the 011 composite. Use cache restore only with the `traficom-` prefix and accept an exact or prefix match when the zip and source metadata are present. On a miss, keep the checks result and write a build-skip notice. On a hit, run build, sanity, and `npm run --silent report -- --json`. Build and sanity failures fail the job.
- Write the 004 report to the job summary. Include the unmapped share among catalog vehicles, worklist rows, makes/models/combinations, and measured completeness. Include a base-branch delta only if a report exists for the actual base commit with the same archive, build settings, and report schema. Label the baseline as unavailable otherwise.
- Keep the PR build job read-only. Add a separate same-repository comment job with `pull-requests: write` using the PR number and report fields. Update one bot-authored comment identified by a hidden marker such as `<!-- unmapped-report -->`. Use a skip notice in place of stale numbers if a later build misses the cache. Fork PRs use the job summary.

## Acceptance criteria

- [ ] A same-repository PR changing `data/**` or `src/**` updates one comment and shows the results or cache-miss notice in the summary.
- [ ] A script-only, test-only, or package-only PR still runs checks. A docs-only PR skips the data build.
- [ ] Exact and prefix cache hits build successfully when the data passes sanity. Missing cache skips only the build. A sanity failure fails the job.
- [ ] A fork PR produces a report or skip notice in the summary with read-only permissions.
- [ ] The workflow stays within the 30-minute timeout.

## Out of scope

- Downloading the register on PRs.
- Uploading `dist/` as a PR artifact.

## How to verify

Use a test PR changing one row in `data/model-overrides.csv` to verify the cache hit, then update the same PR and verify that it has one comment. Exercise a cache miss, a sanity failure, and a fork PR or equivalent workflow fixture. Verify that a script-only change keeps its checks and a docs-only change skips the data build.

```sh
npm run check
```

## Depends on

004, 005, 011.
