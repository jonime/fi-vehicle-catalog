# 011 – Share catalog build steps between workflows

## Status

done

## Problem / motivation

`build-catalog.yml` and `pages.yml` repeat Node setup, dependency installation, checks, cache restoration, download, and build. Changes to those steps can drift between workflows.

## Scope and approach

- Extract shared steps into the local composite action `.github/actions/build-catalog/action.yml`. Both callers check out the repo first. The action sets up Node from `.nvmrc`, installs npm dependencies, and runs `npm run check`.
- Define two modes. `checks-only` stops after checks. `full` also restores/saves the Traficom cache, runs download and build, and runs `npm run sanity`. Spec 012 adds a cache-only mode later.
- Use `checks-only` for current PR runs and `full` for scheduled and manual catalog builds and Pages. Keep catalog artifact upload and Pages-specific steps in their respective workflows. Each scheduled caller still runs its own build.
- Apply 006's SHA pinning rule to external actions inside the composite.

## Acceptance criteria

- [ ] Download+build steps exist in one place only.
- [ ] Both workflows retain their triggers, sanity gates, artifacts, and Pages deployment behavior.
- [ ] Before 012, PR runs use `checks-only` and regular builds use `full`.
- [ ] Workflow YAML is valid (`actionlint` clean if available).

## Out of scope

- Changing triggers or schedules, or sharing built artifacts across workflows.
- Running the build on pull requests (spec 012).

## How to verify

```sh
npm run check
actionlint .github/workflows/*.yml .github/actions/*/action.yml   # if installed
```

Use PR CI to verify checks-only mode. Test the full mode on an authorized workflow ref with Pages configured, recording any checks that require a post-merge run.

## Depends on

001, 002, 005, 006.
