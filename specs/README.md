# Specs

This folder tracks work that needs a spec. See [when to write a spec](../AGENTS.md#specs-backlog). Use the spec with [`AGENTS.md`](../AGENTS.md) for project decisions, [`CONTRIBUTING.md`](../CONTRIBUTING.md) for repository setup and curation, [`README.md`](../README.md) for package usage, and [`FINDINGS.md`](../FINDINGS.md) for the source data analysis.

## Index

Pages deployments and catalog builds are serialized by their workflow concurrency groups.

| #   | Spec                                                                            | Status | Required           | Recommended |
| --- | ------------------------------------------------------------------------------- | ------ | ------------------ | ----------- |
| 001 | [`npm run check` script](001-check-script.md)                                   | done   | –                  | –           |
| 002 | [Set the Node major with `.nvmrc`](002-node-version-file.md)                    | done   | –                  | –           |
| 003 | [Validator for `data/*.csv` in `npm test`](003-data-validator.md)               | done   | –                  | –           |
| 004 | [`report` script for curation progress](004-unmapped-report.md)                 | done   | –                  | –           |
| 005 | [CI sanity check on build output](005-ci-sanity-check.md)                       | done   | 004                | –           |
| 006 | [Pin GitHub Actions and add Dependabot](006-pin-actions-dependabot.md)          | done   | –                  | –           |
| 007 | [Formatter and `.editorconfig`](007-formatter-editorconfig.md)                  | done   | 001                | –           |
| 008 | [Optional pre-commit hook](008-pre-commit-hook.md)                              | done   | 001                | 007         |
| 009 | [Copy catalog build outputs into new worktrees](009-worktree-share-dist.md)     | done   | –                  | –           |
| 010 | [Avoid reinstalling `node_modules` per worktree](010-worktree-node-modules.md)  | done   | –                  | –           |
| 011 | [Share catalog build steps between workflows](011-share-build-workflows.md)     | done   | 001, 002, 005, 006 | –           |
| 012 | [PR build with unmapped count comment](012-pr-build-unmapped-comment.md)        | done   | 004, 005, 011      | –           |
| 013 | [Curate `make-aliases.csv`](013-curate-make-aliases.md)                         | done   | 003, 004           | –           |
| 014 | [Curate model display names](014-curate-model-overrides.md)                     | done   | 004, 013           | –           |
| 015 | [Strip variant junk from model names](015-strip-variant-junk.md)                | done   | 004, 014           | –           |
| 016 | [Recover Mercedes with missing model name](016-recover-mercedes-model.md)       | done   | –                  | 004         |
| 017 | [Old cars missing height](017-old-cars-missing-height.md)                       | done   | –                  | 004         |
| 018 | [Finish npm package and release process](018-npm-package-release.md)            | done   | 001                | –           |
| 019 | [`npm audit` in CI](019-npm-audit-ci.md)                                        | done   | 018                | 006         |
| 020 | [Automatic npm release](020-automatic-release.md)                               | done   | 002, 005, 006, 018 | –           |
| 021 | [Handle transient GitHub Actions failures](021-actions-reliability.md)          | done   | 005, 006           | –           |
| 022 | [PR catalog baseline artifacts](022-catalog-baseline-artifacts.md)              | done   | 004, 012           | –           |
| 023 | [Cache Traficom for npm releases](023-npm-release-traficom-cache.md)            | done   | 020, 021           | –           |
| 024 | [Run the PR title check on `pull_request`](024-pull-request-title-trigger.md)   | done   | –                  | –           |
| 025 | [npm documentation and React quickstart](025-npm-react-quickstart.md)           | done   | 018                | –           |
| 026 | [Recover from failed index loads](026-client-index-recovery.md)                 | done   | 018                | –           |
| 027 | [Share the Traficom snapshot cache](027-shared-traficom-cache.md)               | done   | 011, 023           | –           |
| 028 | [Run lightweight release PR checks](028-release-pr-checks.md)                   | done   | 020, 027           | –           |
| 029 | [Wait for npm registry verification](029-npm-registry-verification-wait.md)     | done   | 020                | –           |
| 030 | [Group GitHub release notes](030-group-github-release-notes.md)                 | done   | 020                | –           |
| 031 | [Load bundled catalog data automatically](031-bundled-catalog-loader.md)        | done   | 025, 026           | –           |
| 032 | [Optional model families and flexible vehicle selection](032-model-families.md) | done   | 018, 031           | –           |
| 033 | [Compact make and model selector data](033-make-model-selector.md)              | done   | 031, 032           | –           |
| 034 | [Vehicle search and autocomplete](034-vehicle-search.md)                        | done   | 033                | –           |
| 035 | [Validate catalog measurements and family totals](035-catalog-integrity.md)     | done   | 005, 032           | –           |
| 036 | [Run consumer checks for public API and demo changes](036-pr-checks.md)         | done   | 012, 025, 034      | –           |
| 037 | [Tighten TypeScript checks for the package](037-typescript-checks.md)           | done   | 001, 034           | 036         |
| 038 | [Test shared requests and recovery after failed loads](038-client-recovery.md)  | done   | 026, 034           | 036         |
| 039 | [Measure search quality with sample queries](039-search-quality.md)             | done   | 033, 034           | –           |
| 040 | [Extract the demo autocomplete](040-demo-autocomplete.md)                       | done   | 034                | 038         |
| 041 | [Compile the public search entry point from TypeScript](041-search-entry.md)    | done   | 034                | 036, 037    |
| 042 | [Expand search coverage for Finnish shoppers](042-search-coverage.md)           | done   | 039                | –           |
| 043 | [Add shopper aliases supported by search misses](043-search-aliases.md)         | todo   | 034, 042           | 041         |
| 044 | [Audit remaining model names and normalization gaps](044-model-name-audit.md)   | todo   | 004, 014, 015, 032 | 035         |
| 045 | [Extend strict checks to scripts and parsers](045-strict-tooling.md)            | todo   | 036, 037           | –           |
| 046 | [Separate release planning from publishing](046-release-modules.md)             | todo   | 030, 047, 048      | 045         |
| 047 | [Schedule weekly and manual npm releases](047-release-schedule.md)              | todo   | 020, 028, 029      | –           |
| 048 | [Check publishable package changes before releasing](048-package-changes.md)    | todo   | 018, 020, 047      | –           |
| 049 | [Preview pending npm releases](049-release-preview.md)                          | todo   | 030, 047, 048      | –           |

The manual [0.1.0 bootstrap](../RELEASING.md#published-baseline) is complete. The owner controls automated publication under 020 through `NPM_RELEASE_ENABLED`.

## Suggested order

Start 043, 044 and 047 independently. For releases, follow 047 with 048 and then 049. Revisit 046 only after 047 and 048. See the [roadmap](../ROADMAP.md) for priorities and start conditions.

## Workflow

- Pick a spec with status `todo` whose required dependencies are `done` and whose start conditions are met. Recommended specs can land later.
- Implement it in its **own worktree and PR**. Keep the PR within the spec's scope. Use the [spec policy](../AGENTS.md#specs-backlog) for follow-up changes.
- The same PR sets the spec's Status to `done` when implementation and verification are complete, updates the index table above to match, and updates `AGENTS.md` Status and the docs the spec names. Use `in-progress` only while work remains; check both status fields before marking the PR ready for review so `in-progress` is not merged accidentally.
- Run the commands in the spec's "How to verify" before finishing (at least `npm run typecheck && npm test`, or `npm run check` once spec 001 is done).
- Decisions in `AGENTS.md` still apply. If a spec conflicts with them, stop and ask the owner.
- To add a spec: copy the template below to the next free number (`NNN-slug.md`, zero-padded, never reuse numbers), and add a row to the index.

## Template

````md
# NNN – Title

## Status

todo | in-progress | done

## Problem / motivation

Why this matters; what is wrong or missing today.

## Scope and approach

What to change and how, with file paths and names.

## Acceptance criteria

- [ ] Observable, checkable outcomes.

## Out of scope

- What must not be done in this change.

## How to verify

```sh
npm run typecheck && npm test
```

## Depends on

Required spec numbers, or "None". List recommended dependencies separately when relevant.
````
