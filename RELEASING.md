# Releasing the catalog

## Verify a private tarball

Use a clean checkout of the exact source commit and the pnpm version pinned in `package.json`. The smoke check uses the npm CLI to pack and install the tarball as an npm registry consumer. The repository and the staged package are private. `PACKAGE_NAME` overrides the provisional `fi-vehicle-catalog` staging name. `PACKAGE_VERSION` defaults to `0.1.0`.

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm run download
pnpm run build
pnpm run sanity
pnpm run package:stage
npm pack --dry-run ./dist-pkg
pnpm run package:smoke
```

Staging splits the catalog, compiles the browser-safe client, and includes the Traficom attribution. The smoke check verifies the tarball contents, reports both sizes, installs it in an isolated consumer, checks TypeScript declarations, and reads bundled data. `dist-pkg/data-manifest.json` records the source commit, register archive SHA-256, snapshot date where known, catalog counts, and versioned data hash.

## Bootstrap version 0.1.0

The repository owner approves the public npm name and first publication.

1. Check out the exact `main` commit to be released and use a clean checkout. Download a fresh register archive by running `pnpm run download` without a cached archive, or verify the cached archive independently against the upstream bytes.
2. Run the private verification above with `PACKAGE_NAME` set to the approved name and `PACKAGE_VERSION=0.1.0` when staging. Verify the recorded source commit and snapshot.
3. As the owner, remove `private` from `dist-pkg/package.json`. Run `pnpm run package:smoke` again and preserve the tarball from that check by setting `PACKAGE_TARBALL_DIR` to an existing absolute output directory. Publish that exact `.tgz` with `npm publish /absolute/path/to/package-0.1.0.tgz --access public`.
4. Tag the source commit recorded in the manifest as `v0.1.0`, push the tag, and create the matching GitHub Release. Confirm `npm view <package-name>@0.1.0 version` and inspect `data-manifest.json` in the registry tarball to verify the version and source commit.

## Automated releases

Use a Conventional Commit pull request title. Squash merges use the PR title as the commit subject and the PR description as the body so a `BREAKING CHANGE:` footer survives. Set the GitHub merge method and required title check in repository settings.

The release workflow runs on pushes to `main`, weekly, and on manual dispatch. Every run builds from a fresh Traficom archive, sanity-checks the catalog, and verifies the private tarball. The dry run compares the staged data hash and commit messages with the manifest in npm `latest`. Before bootstrap, it reports the missing baseline and can exercise the decision with a fixture. To run both locally after staging the package:

```sh
node scripts/release.ts --dry-run
node scripts/release.ts --dry-run --fixture
```

A `feat` bumps minor. A `fix`, `perf`, `data` commit, or a register archive or catalog-data change on its own bumps patch. A breaking change bumps major, or minor while the version is `0.x`. A deliberate rename or removal of a published make, model, or make-file path is breaking. Use `!` in the title, for example `data!: update published model spellings`. Entries can also disappear as the register changes or groups fall below the inclusion threshold. Those snapshot-only changes follow the data patch rule.

### Owner enablement

1. Finish the manual `0.1.0` bootstrap above. The npm manifest, Git tag, and GitHub Release must agree.
2. In GitHub Actions repository variables, set `NPM_PACKAGE_NAME` to the approved package name. Run the workflow manually to confirm it reads and verifies the bootstrap in dry-run mode.
3. Configure npm Trusted Publishing for this repository and `.github/workflows/release.yml`, and confirm the public repository and package qualify for npm provenance. The workflow uses a GitHub-hosted runner and OIDC.
4. Set `NPM_RELEASE_ENABLED` to `true` to enable live releases. Remove the variable or set it to `false` to disable publication. Each enabled run confirms that its source commit is current `main` before publishing. The publishing job packs and tests the final versioned tarball, publishes that same tarball, and records the source commit as a Git tag and GitHub Release.

If npm publication succeeds before the Git tag or GitHub Release is recorded, rerun the workflow on current `main`. It validates the immutable registry tarball and repairs the missing GitHub metadata without republishing. A run that sees an unclear publish result checks the registry for that exact version. Resolve mismatched commits or versions before retrying.
