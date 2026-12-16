# 018 – Finish the npm package and release process

## Status

todo

## Problem / motivation

The browser-safe client (`src/index.ts`, `createCatalogClient`) and per-make output (`npm run split` → `dist/data/index.json` + `makes/<slug>.json`) exist, but the package cannot be installed yet: no `exports`/`files`, no type declarations, no data bundling and no release process. (Former AGENTS.md backlog item 6.)

The owner approves the public package name and first publication. Implementation ends with a local or CI tarball and a documented release procedure.

## Scope and approach

- Stage a single npm package in `dist-pkg/` with the compiled ESM client, declarations, and generated `data/index.json` and `data/makes/*.json` from the same build. Report the packed and unpacked sizes. If the size warrants separate packages, settle that layout with the owner and update 020 before proceeding.
- Keep the repository package private. Generate the staged package manifest with the reviewed package name, version, license, ESM and type entry points, file allowlist, `sideEffects: false`, and `repository`. Move build-only dependencies such as `csv-parse` to development dependencies if consumers need none. Keep the staged runtime dependency list aligned with the root lockfile's production dependencies for 019.
- Document how an application serves the bundled `data/` directory, how to set `baseUrl` for that directory or a versioned CDN URL, and how Node consumers can use the custom JSON loader with local files. Keep the register pipeline's scripts native-TypeScript.
- Include Traficom attribution in the package with the source, CC BY 4.0 license link, statement that the data was modified, and the snapshot date when known. Preserve the MIT license for the code.
- Include `data-manifest.json` inside the staged package for 020. Record the version, exact source commit, archive SHA-256, source metadata, snapshot date if known, counts, and a versioned data hash. Derive the hash from sorted data file paths and their content digests. For `data/index.json`, hash a deterministic JSON representation excluding `generatedAt` and `source`. Include the archive digest in the data hash so a new register archive can trigger a release even when filtered catalog entries are identical.
- Run package staging, `npm pack --dry-run`, and the tarball smoke test in CI after the catalog build and split. Install the actual tarball into an isolated consumer, import the client, resolve its declarations, and load a make from bundled data. Check the packed file list and sizes.
- Add `RELEASING.md` describing the owner-approved manual `0.1.0` bootstrap. Use a fresh or independently validated archive and stage version `0.1.0` for the exact `main` commit. Once approved, the owner removes the private flag from the staged manifest, then packs, smoke-tests, and publishes that tarball. The owner creates the matching `v0.1.0` tag and GitHub Release and confirms the version and manifest in the registry. Spec 020 owns the automated workflow.

## Acceptance criteria

- [ ] `npm pack --dry-run` lists only the package manifest, compiled client, declarations, data, data manifest, README, and license/attribution.
- [ ] The installed tarball passes the import, type resolution, and bundled-data smoke checks in CI.
- [ ] Identical snapshot bytes and catalog content produce the same data hash across rebuilds. Changed catalog content or archive digest changes the hash.
- [ ] Attribution text is present in the package.
- [ ] `RELEASING.md` documents the manual bootstrap with matching package, source commit, and Git tag. The repository and CI staging manifests remain private through implementation.
- [ ] `npm run check` passes.

## Out of scope

- Automatic releases and versioning (spec 020).
- Publishing, creating a release, adding npm credentials, or choosing the final public name without the owner.

## How to verify

```sh
npm run check
npm run download && npm run build && npm run split
# Run the package staging script, then run npm pack --dry-run in dist-pkg/.
# Run the smoke test against a real tarball produced from that same directory.
```

## Depends on

001. Needs the owner's approval before any publish step.
