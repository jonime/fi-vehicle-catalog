# 018 – Finish the npm package and release process

## Status

todo

## Problem / motivation

The browser-safe client (`src/index.ts`, `createCatalogClient`) and per-make output (`npm run split` → `dist/data/index.json` + `makes/<slug>.json`) exist, but the package cannot be installed yet: no `exports`/`files`, no type declarations, no data bundling and no release process. (Former AGENTS.md backlog item 6.)

**Publishing to npm needs the owner's approval. Prepare everything, but never run `npm publish`, never create a release, and never add an npm token to the repo.**

## Scope and approach

- Decide the package layout and write it in the PR description: client code + data in one package, or code in one and data in another (data is big; check sizes of `dist/data`).
- `package.json`: remove `"private": true` only when preparing the release (keep it until the owner approves); add `name` (check availability and scope with the owner), `version`, `license`, `exports`, `types`, `files`, `sideEffects: false`, `repository`.
- Build ESM JS + `.d.ts` into `dist-pkg/` (e.g. `tsc -p tsconfig.build.json` with `declaration: true`, or esbuild + tsc declarations). Keep scripts native-TypeScript (no build step) for the pipeline itself.
- Bundle the generated `dist/data` (`index.json` and `makes/*.json`) so the client can load it by relative URL or from a CDN; document both in `README.md`.
- Attribution: package `README`/`LICENSE` text must carry the Traficom CC BY 4.0 attribution (source, license link, date of the snapshot, statement that data was modified).
- Add `npm pack --dry-run` to CI to show the package contents and size; add a smoke test that installs the packed tarball in a temp dir and imports the client.
- Document the release steps (version bump, build, `npm pack`, `npm publish --provenance` from a GitHub Actions workflow triggered by the owner) in a new `RELEASING.md`, but add the publish workflow only as `workflow_dispatch` and leave it clearly disabled until approved.

## Acceptance criteria

- [ ] `npm pack --dry-run` lists only intended files (compiled client, `.d.ts`, data, README, LICENSE/attribution).
- [ ] The smoke test imports the packed client and loads a make from the bundled data.
- [ ] Attribution text is present in the package.
- [ ] `RELEASING.md` exists; nothing is published and `"private": true` is kept until the owner approves.
- [ ] `npm run check` passes.

## Out of scope

- Automatic releases and versioning (spec 020).
- Actually publishing, choosing the final public name without the owner.

## How to verify

```sh
npm run check
npm run download && npm run build && npm run split
npm pack --dry-run
```

## Depends on

001. Needs the owner's approval before any publish step.
