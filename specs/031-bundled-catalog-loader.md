# 031 – Load bundled catalog data automatically

## Status

done

## Problem / motivation

The npm package includes the catalog, but an app had to copy it to a public directory and set the URL before looking up a vehicle.

## Scope and approach

Expose `createCatalogClient()` without options. Generate a map of lazy JSON imports when staging the package. Node.js ESM loads the JSON from the installed package, and Vite serves data chunks from the app. Use a shared internal client for the static Pages demo and update the package quickstart and React example.

## Acceptance criteria

- [x] A clean Node.js ESM consumer uses the parameterless client from the staged tarball.
- [x] Vite dev and production builds run the React example with the same API. The production preview under `/shop/` requests the index and only the selected makes.
- [x] The picker displays dimensions, missing values, and load errors. The quickstart needs only an npm install and a client import.

## Out of scope

Catalog schema and curation changes, additional bundler integrations, and npm publication.

## How to verify

```sh
npm run check
npm run build:if-stale
npm run package:stage
npm run package:smoke:browser
npm run site
```

## Depends on

025 and 026.
