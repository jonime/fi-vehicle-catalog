# 012 – Real build on PRs touching `data/**` or `src/**`, with unmapped count as a PR comment

## Status

todo

## Problem / motivation

Pull requests currently run only typecheck and tests (`build-catalog.yml` skips download and build on PRs). A curation or normalization PR can change the output a lot, and the reviewer cannot see by how much without building locally.

## Scope and approach

- On `pull_request` with changes under `data/**` or `src/**` (path filter), restore the cached Traficom zip (`actions/cache` with the `traficom-` key; **restore only**, never download on PRs – if the cache is missing, skip the build and say so in the job summary), run `npm run build`, `npm run sanity` (spec 005) and `npm run report -- --json` (spec 004).
- Post (or update – find the previous comment by a hidden marker such as `<!-- unmapped-report -->`) one PR comment with: unmapped vehicle share, unmapped rows, makes/models/combinations, share of complete groups, and the difference against the base branch if a base report is available (the weekly `build-catalog` run or a build of `main` cached by commit SHA).
- Permissions: add `pull-requests: write` only to the job that comments. Fork PRs have a read-only token; the comment step must be skipped there, with the numbers still in `$GITHUB_STEP_SUMMARY`.
- Keep the cache-restore, build and report steps in the shared action from spec 011.

## Acceptance criteria

- [ ] A PR touching `data/**` or `src/**` gets a single, updated comment with the report numbers.
- [ ] A PR touching only docs/specs does not run the build.
- [ ] Missing cache or fork PR: the job passes with a notice and a summary, not a failure.
- [ ] The workflow stays within the 30-minute timeout.

## Out of scope

- Downloading the register on PRs.
- Uploading `dist/` as a PR artifact.

## How to verify

Open a test PR that changes one row in `data/model-overrides.csv`, confirm the comment appears, push a second commit and confirm the comment is updated rather than duplicated. Locally:

```sh
npm run check
```

## Depends on

004, 005, 011.
