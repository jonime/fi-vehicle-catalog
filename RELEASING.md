# Releasing the catalog

## Verify a private tarball

Use a clean checkout of the exact source commit. The repository and the staged package are private. `PACKAGE_NAME` overrides the provisional `fi-vehicle-catalog` staging name. `PACKAGE_VERSION` defaults to `0.1.0`.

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

## Bootstrap version 0.1.0

The repository owner approves the public npm name and first publication.

1. Check out the exact `main` commit to be released and use a clean checkout. Download a fresh register archive by running `npm run download` without a cached archive, or verify the cached archive independently against the upstream bytes.
2. Run the private verification above with `PACKAGE_NAME` set to the approved name and `PACKAGE_VERSION=0.1.0` when staging. Verify the recorded source commit and snapshot.
3. As the owner, remove `private` from `dist-pkg/package.json`. Run `npm run package:smoke` again and preserve the tarball from that check by setting `PACKAGE_TARBALL_DIR` to an existing absolute output directory. Publish that exact `.tgz` with `npm publish /absolute/path/to/package-0.1.0.tgz --access public`.
4. Tag the source commit recorded in the manifest as `v0.1.0`, push the tag, and create the matching GitHub Release. Confirm `npm view <package-name>@0.1.0 version` and inspect `data-manifest.json` in the registry tarball to verify the version and source commit.
