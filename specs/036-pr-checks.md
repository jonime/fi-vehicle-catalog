# 036 – Run consumer checks for public API and demo changes

## Status

done

## Problem / motivation

A pull request changing only `demo/main.ts` or `tsconfig.json` misses the catalog workflow. A change to `src/search.ts` or `src/client.ts` alone currently selects the cached catalog build, which skips the packed Node.js consumer and Playwright tests.

## Scope and approach

Update both the pull request path filters and the build mode selection in [.github/workflows/build-catalog.yml](../.github/workflows/build-catalog.yml). Keep the existing shared action and the existing full-build paths. Apply the following rules to the complete set of changed files, in order.

| Example change                                                                                                                                     | Expected mode       | Coverage                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------- |
| `demo/**`, `src/search.ts`, `src/client.ts`, `src/types.ts`, `src/catalog-loader.d.ts`, `src/index.ts`, `tsconfig.json` or `tsconfig.package.json` | `full`              | Project checks, catalog build, sanity, package staging, Node.js and browser smoke tests |
| Existing package tooling, package guide or React example changes                                                                                   | `full`              | Same consumer checks                                                                    |
| Other `src/**` or `data/**` changes                                                                                                                | `cached-pr`         | Project checks plus build and sanity when the snapshot is cached                        |
| Only `test/**`                                                                                                                                     | `checks-only`       | Project checks                                                                          |
| Only `ROADMAP.md` or `specs/**`                                                                                                                    | No catalog workflow | Documentation only                                                                      |

Keep the existing defaults for other paths and non-PR events. The browser smoke script already runs the Node.js checks against the same tarball. Avoid a second install and test run. Update the CI description in [CONTRIBUTING.md](../CONTRIBUTING.md#submit-a-pull-request).

## Acceptance criteria

- [x] Each single-path case above selects the expected mode. A mixed change to a mapping CSV and search selects `full`.
- [x] A repeatable test exercises the actual mode selection with representative file lists. Check the workflow trigger paths separately so a missing trigger cannot hide a valid mode.
- [x] A full run includes the staged package, search-only Vite fixture and demo interaction tests. A cache miss still allows the lightweight data PR checks to finish with a notice.
- [x] Push, schedule and manual builds still run in full. Pull requests cannot publish or deploy.

## Out of scope

Changing release policy, cache keys, download behavior, workflow permissions or Pages deployment.

## How to verify

```sh
npm run check
actionlint .github/workflows/build-catalog.yml
```

Use the actionlint version pinned in the release workflow. Record the single-path and mixed-path results in the PR and confirm the workflow change itself runs the full job in Actions.

## Depends on

Required 012, 025 and 034.
