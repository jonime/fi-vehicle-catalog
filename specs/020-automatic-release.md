# 020 – Automatic npm release

## Status

done

## Problem / motivation

Spec 018 prepares the npm package and its first manual release. Subsequent releases should publish automatically when main contains releasable commits or the packaged data changes.

**Publishing to npm needs the owner's approval.** The owner publishes `0.1.0` and creates its baseline tag using 018. Keep automation in dry-run mode until the owner enables it. Later releases use Trusted Publishing without an npm token.

## Versioning rules

- Require Conventional Commit PR titles and squash merges. Configure GitHub to use the PR title as the squash commit subject.
- Compute the bump from full commit messages after the last reconciled release tag on `main`. Apply the highest bump in the range.

  | Commit type                                                      | Bump       |
  | ---------------------------------------------------------------- | ---------- |
  | `feat`                                                           | minor      |
  | `fix`, `perf`, `data`                                            | patch      |
  | any type with `!` (e.g. `feat!:`) or a `BREAKING CHANGE:` footer | major      |
  | `docs`, `chore`, `ci`, `test`, `refactor`, `build`, `style`      | no release |

- **Data-only release.** If the commit range has no bump but the 018 data hash differs from the baseline manifest, release a patch. An identical archive and catalog rebuilt at a different time have the same hash.
- While the version is `0.x`, breaking changes bump minor instead of major; other rules are unchanged. Switching to `1.0.0` is a manual decision of the owner.
- The existing client looks up makes and models by name, and the index exposes per-make file paths. Mark code or curation changes that deliberately rename or remove published lookup names or make paths as breaking using `!` in the PR title. Document that entries can also disappear naturally when the Traficom snapshot changes or year groups fall below the inclusion threshold. Those snapshot-only changes follow the data patch rule.

## Scope and approach

- Add `scripts/release.ts` as native TypeScript. Put the decision in a pure function `decideRelease({ lastVersion, commitMessages, dataHash, lastDataHash })` returning the bump, next version, and reason. Parse Conventional Commit subjects and breaking-change footers from full messages. Cover the table, highest-bump precedence, pre-1.0 behavior, data-only changes, and unchanged data with unit tests.
- Read the baseline from the npm `latest` tarball's data manifest (018), and reconcile its recorded version and source commit with the corresponding Git tag and release. A missing bootstrap produces an explicit outcome in dry-run mode and blocks live publication.
- Use `.github/workflows/release.yml` on pushes to `main`, a weekly schedule, and manual dispatch, with a single release concurrency group. Check out full history and tags, set up Node from `.nvmrc` with an npm CLI supported by Trusted Publishing, run `npm ci` and `npm run check`, then download, build, sanity-check, split, and stage the package. Obtain a fresh archive or verify a cached archive against the upstream source with a reliable validator. File size alone cannot detect a same-size snapshot change.
- A read-only dry run prints the baseline and decision and verifies the staged tarball with `npm pack --dry-run`. Use a fixture baseline to exercise the bump before the first publish. Keep the staging and smoke checks usable before the owner confirms the final npm name.
- Live publication requires `NPM_RELEASE_ENABLED=true`, the current `main` ref, a verified bootstrap, and a passing build and pack check. Give only the gated publishing job `contents: write` and `id-token: write`. Use npm Trusted Publishing with provenance on a supported GitHub-hosted runner. Confirm repository and package eligibility for provenance before enabling the gate.
- In the gated job, set the decided version in the staged package and its data manifest and remove the private flag from the staged package manifest. Pack and smoke-test the final versioned tarball before publishing that same file. Tag the exact source commit as `v<version>` and create the matching GitHub Release. Keep version changes in the artifact only.
- Make reruns recover partial releases. Before choosing a new version, reconcile a published version whose tag or release is missing using its immutable package manifest and recorded commit. If publication returns an uncertain result, check the registry before attempting it again. A conflicting version or tag stops the run with a clear error. Test a retry after publication succeeds and tag or release creation fails.
- Add a pinned `amannn/action-semantic-pull-request` check with the commit types from the table. Update `AGENTS.md` and `RELEASING.md` with the title convention, catalog compatibility policy, bootstrap, and enable/disable procedure.

## Owner steps (not done by the implementer)

1. Enable squash merges, make the PR title the squash commit subject, and require the PR title check on `main`. Use the PR description as the squash commit body to preserve any `BREAKING CHANGE:` footer. Disable merge methods that bypass the squash convention.
2. Follow 018's manual bootstrap for `0.1.0`, including its data manifest, Git tag, and GitHub Release.
3. Configure npm Trusted Publishing for the repository and `release.yml`, and verify that the repository and package support the requested provenance.
4. Set `NPM_RELEASE_ENABLED=true` after approving automated publication.

## Acceptance criteria

- [ ] Tests cover every bump rule, breaking footers, highest-bump precedence, `0.x` behavior, data-only patches, and identical rebuilds.
- [ ] The workflow runs end to end in dry-run mode without publish or tag permissions. A missing bootstrap is reported clearly, and a fixture exercises the release decision.
- [ ] Live mode is gated to an approved `main` build and configured for OIDC and provenance. A failed sanity or pack check blocks publishing.
- [ ] Simulated partial releases recover missing GitHub metadata without republishing. Conflicts and an unverified bootstrap fail closed.
- [ ] The PR title check rejects unsupported titles. `AGENTS.md` and `RELEASING.md` document the flow and compatibility policy.
- [ ] `npm run check` passes.

## Out of scope

- Publishing, creating the npm account/package, or moving to `1.0.0`.
- Splitting code and data into two packages (decide in 018).
- semantic-release / release-please.

## How to verify

```sh
npm run check
node scripts/release.ts --dry-run
```

Exercise dry-run CI with the gate unset and use test fixtures for a missing bootstrap and a partial release.

## Depends on

002, 005, 006, 018. Owner approval is required to enable live publication.
