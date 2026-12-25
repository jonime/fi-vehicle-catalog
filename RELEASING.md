# Releasing the catalog

## Verify a private tarball

Use a clean checkout of the exact source commit. Local staging marks the package private. `PACKAGE_NAME` defaults to the published name, `fi-vehicle-catalog`. `PACKAGE_VERSION` defaults to `0.1.0`.

```sh
npm ci
npm run check
npm run download
npm run build
npm run sanity
npm run package:stage
npm pack --dry-run ./dist-pkg
npm run package:smoke
```

Staging splits the catalog, compiles the browser-safe client, and includes the Traficom attribution. The smoke check verifies the tarball contents, reports both sizes, installs it in an isolated consumer, checks TypeScript declarations, and reads bundled data. `dist-pkg/data-manifest.json` records the source commit, register archive SHA-256, snapshot date where known, catalog counts, and versioned data hash.

## npm package page

Edit [`docs/package-README.md`](docs/package-README.md) to update the guide shown on npm. Staging and publication render it as the tarball's root `README.md` with the package name, version, and source commit. The npm package page picks it up when the next version is published to `latest`. A `docs` commit alone does not trigger a release with unchanged catalog data.

## Published baseline

[fi-vehicle-catalog@0.1.0 on npm](https://www.npmjs.com/package/fi-vehicle-catalog/v/0.1.0) and [GitHub Release v0.1.0](https://github.com/jonime/fi-vehicle-catalog/releases/tag/v0.1.0) record the manual bootstrap. The registry tarball matches the tarball from the final smoke test. Its `data-manifest.json` records version `0.1.0`, source commit `491f0ec6b2bdf236771e8cad93bd8c53ebab4b3a`, and Traficom snapshot `2026-09-30`. The `v0.1.0` tag points to that source commit.

To verify the baseline, run `npm view fi-vehicle-catalog@0.1.0 version` and `npm pack fi-vehicle-catalog@0.1.0` in a temporary directory. Inspect `package/data-manifest.json` in the tarball and compare its version and source commit with the tag and release. The [bootstrap procedure at the release tag](https://github.com/jonime/fi-vehicle-catalog/blob/v0.1.0/RELEASING.md#bootstrap-version-010) records how the tarball was prepared and published.

## Automated releases

Use a Conventional Commit pull request title. Squash merges use the PR title as the commit subject and the PR description as the body so a `BREAKING CHANGE:` footer survives. Set the GitHub merge method and required title check in repository settings.

Pull requests that change the release workflow, shared catalog action, or release and download tooling run the release and downloader tests and validate the workflow with actionlint. Package-related PRs still get the Build catalog smoke tests. Pushes to `main` run Build catalog validation.

The npm release workflow runs every Monday at 07:00 UTC. In **Actions → npm release → Run workflow**, choose one of two modes.

- **preview** is the default. Choose any branch to build and smoke-test its package, then open the run’s **Summary** to see the release plan. The run has read-only repository permissions.
- **publish** requires current `main`. Use it for an immediate release of the complete pending batch, including any new Traficom snapshot.

Both paths check Traficom with a HEAD request and reuse a cached archive when its validators match. Each full run builds and sanity-checks the catalog and verifies the private tarball. With `NPM_PACKAGE_NAME` configured, the plan uses verified npm `latest` and GitHub release metadata as its baseline. The release plan in the job summary and CLI shows the package, verified baseline and candidate commits, Traficom snapshot date, data hash comparison, changed package paths and pending squash commits. It identifies the commits that contribute a bump and includes draft release notes for a proposed release. Long commit lists link to the full source comparison. If the summary omits packed-file paths, see the plan log for the full list.

The plan states its decision and whether the invocation permits release writes. For example, with `0.6.0` published, a feature and a fix that both touch packed code qualify for a single minor release, `0.7.0`. A documentation commit appears in the same batch and draft notes. If packed code and catalog data match, the plan says **Skip release** and omits the proposed version. A new snapshot can produce a patch even when the pending commit list is empty. Missing or unsupported inputs are identified in the plan for review.

A later **publish** request recalculates the plan from current `main`, the latest registry baseline and the current snapshot.

Commit titles affect the version only when their paths apply to a packed change. Demo, CI, test, and documentation changes do not qualify. The comparison also ignores staging flags, version fields, generation timestamps, and tar metadata. A changed make inventory includes the associated generated loader entries in the catalog change.

| Verified change                                 | Version decision                                                       |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| Package and catalog match                       | Skip publication.                                                      |
| Catalog or snapshot only                        | Patch. Deliberate lookup renames or removals follow the breaking rule. |
| Package code, declarations, or runtime settings | Use the highest applicable Conventional Commit bump.                   |
| Both package and catalog                        | Apply the highest of the two decisions once.                           |

A maintenance-only package change is listed for review and waits for an eligible package or catalog release. If a changed file contains an overlooked feature or fix, open a follow-up PR before publication. Use a `feat:` or `fix:` title, touch the affected package input in that PR, and explain the pending change in the description. Run a branch preview to verify the resulting version.

The publish job verifies the plan against the staged package and current baseline, then checks that the final smoke-tested tarball differs only by the expected versioning edits. It checks npm `latest` again before publishing that same file. A weekly run after a manual release uses the new baseline.

Scheduled and manual publication share one concurrency group. Previews run independently. The publish job requires an actionable plan, an approved `NPM_PACKAGE_NAME`, and `NPM_RELEASE_ENABLED=true`. Set `NPM_RELEASE_ENABLED` to `false` or remove it to pause publishing while keeping plans available.

If a run reports a stale source commit, dispatch again from current `main`. If npm accepted the version and GitHub metadata creation failed, verify that npm `latest` points to the expected version and dispatch **publish** from current `main` to repair the missing tag or GitHub Release. If npm or GitHub reports a conflicting baseline, check the registry manifest and GitHub metadata before retrying.

To check the full release path before merge, run **preview** on the PR branch. To preview locally, stage the package and run the same read-only command using a checkout with the release tags and working GitHub CLI access. Use the fixture to exercise a synthetic decision without registry or GitHub access.

```sh
NPM_PACKAGE_NAME=fi-vehicle-catalog node scripts/release.ts --dry-run
node scripts/release.ts --dry-run --fixture
```

An applicable `feat` bumps minor. An applicable `fix`, `perf`, or `data` commit bumps patch. A register archive or catalog-data change qualifies for a patch on its own. A breaking change bumps major, or minor while the version is `0.x`. A deliberate rename or removal of a published make, model, or make-file path is breaking. Use `!` in the title, for example `data!: update published model spellings`. Entries can also disappear as the register changes or groups fall below the inclusion threshold. Those snapshot-only changes follow the data patch rule.

[GitHub Releases](https://github.com/jonime/fi-vehicle-catalog/releases) records the changelog. Each release groups squash commit titles since the previous release under Breaking changes, Features, Bug fixes and performance, Catalog data, Documentation, and Maintenance. Empty sections are omitted. Data-only releases show the Traficom snapshot date from the published package manifest, including releases driven by a snapshot update with no new commits.

### Owner enablement

1. Verify the published baseline above. The npm manifest, Git tag, and GitHub Release must agree.
2. In GitHub Actions repository variables, set `NPM_PACKAGE_NAME` to `fi-vehicle-catalog`. Run the workflow manually to confirm it reads and verifies the published baseline in dry-run mode.
3. Configure npm Trusted Publishing for this repository and `.github/workflows/release.yml`, and confirm the public repository and package qualify for npm provenance. The workflow uses a GitHub-hosted runner and OIDC.
4. Set `NPM_RELEASE_ENABLED` to `true` to enable live releases. Remove the variable or set it to `false` to disable publication. Each enabled run confirms that its source commit is current `main` before publishing. The publishing job packs and tests the final versioned tarball, publishes that same tarball, and records the source commit as a Git tag and GitHub Release.

If an enabled run publishes to npm before recording the Git tag or GitHub Release, rerun the workflow on current `main`. It validates the immutable registry tarball and repairs the missing GitHub metadata without republishing. After calling npm publish, the workflow gives the registry up to 20 minutes to make the exact version available and point npm `latest` at it. If verification times out, check npm for that version before rerunning. Resolve mismatched commits or versions before retrying.
