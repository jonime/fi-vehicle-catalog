# 025 – npm documentation and React quickstart

## Status

done

## Problem / motivation

The published package has a typed ESM client and bundled catalog data. Its npm README is a single paragraph that points to the repository. A React developer needs to know how to serve the data, wire up the three selections and handle missing measurements. The existing tarball smoke test exercises Node with a custom file loader. A browser consumer also needs to verify the default HTTP loader and static asset paths in a production build.

## Scope and approach

- Keep an editable package README at `docs/package-README.md` and stage it as `dist-pkg/README.md` in `scripts/package.ts`. Keep the documentation usable from the npm listing and render any package name and version placeholders from the staged manifest. Point the root `README.md` package section to the consumer guide and runnable example, keeping contributor commands in the repository README.
- Start the package README with install instructions and a short `createCatalogClient` example. Describe the browser asset layout, a version-pinned CDN URL for evaluation, same-origin hosting for production and the Node ESM example with a file loader. State the tested consumer environments and distinguish them from the repository build toolchain. Link to the repository, issues, release notes, and attribution instructions from npm.
- Include a compact API reference for `createCatalogClient`, `baseUrl`, `fetchJson`, `index()`, `makes()`, `make()`, `models()`, `years()` and `vehicle()`. Describe exact catalog names, missing-result behavior and failed requests. Explain first-use year, mm and kg, `median`, `min`, `max`, `n`, missing measurements, `complete`, snapshot provenance, and Traficom attribution.
- Add a runnable Vite + React + TypeScript example in `examples/react-vite/` with its own development dependencies. Use a reusable client and provide a cross-platform asset copy command that resolves the installed package's data directory and copies it to `public/vehicle-data/` before development and production builds. Use Vite's `BASE_URL` so the production example works under a deployment path such as `/shop/`.
- Show make, model, and first-use year selection and dimensions. Reset dependent selections when an upstream choice changes. Ignore obsolete responses after a selection changes and render loading, error, and missing-measurement states. Include the required data attribution in the UI.
- Add a browser smoke check that installs the staged npm tarball into an isolated copy of the example. Keep the existing Node tarball smoke check. Run the new check alongside it in CI where a staged tarball is available. Serve the production output locally so the check can run independently of a CDN.

## Acceptance criteria

- [x] The packed `README.md` is a standalone getting-started guide with working links, an install command, both browser asset options, the Node example, API and data reference, and attribution. An existing `npm run package:smoke` check continues to pass.
- [x] The runnable example type-checks and builds against an installed tarball. The browser check selects a real make, model, and first-use year and sees a dimension with its unit in the production build served under `/shop/`.
- [x] The first catalog request is for `index.json`. Choosing a make fetches that make file, and the rest of the selection works from that file without downloading the full catalog. Changing a make clears downstream selections. A missing measurement and a failed data request have explicit UI states.
- [x] Release notes are discoverable from the npm README. `npm run check` passes.

## Out of scope

- React-specific exports, runtime dependencies, and a published selector component.
- Catalog schema, normalization, or client retry policy changes.
- npm publishing and release automation enablement.

## How to verify

```sh
npm run check
npm run download && npm run build
npm run package:stage
npm run package:smoke
npm run package:smoke:browser
```

The browser smoke command runs the Node consumer and reuses its verified tarball. Inspect the tarball README and follow the quickstart in the example with the locally served data.

## Depends on

18.
