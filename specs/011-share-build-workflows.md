# 011 – Share download and build between workflows

## Status

todo

## Problem / motivation

`build-catalog.yml` and `pages.yml` repeat the same steps: checkout, Node setup, `npm ci`, check, restore the Traficom cache, `npm run download`, `npm run build`. Changes (cache key, Node version, extra steps) must be made twice and can drift. Both also run weekly at 06:00 on Monday, so the zip is downloaded and the catalog built twice.

## Scope and approach

- Extract the shared steps into a **composite action** `.github/actions/build-catalog/action.yml` (setup Node from `.nvmrc` if present, `npm ci`, restore/save the `.cache` cache, `npm run download`, `npm run build`), or into a reusable workflow (`workflow_call`) – pick one and say why in the PR. Prefer the composite action unless artifacts must pass between jobs.
- Use it from both workflows. `pages.yml` keeps its Pages-specific steps (`npm run site`, `configure-pages`, `upload-pages-artifact`, `deploy-pages`).
- Optionally make the weekly `pages.yml` run consume the `dist/` artifact of `build-catalog.yml` instead of rebuilding; only do this if it is simple and does not remove the manual `workflow_dispatch` use of each workflow.
- Keep action versions SHA-pinned if spec 006 is done.

## Acceptance criteria

- [ ] Download+build steps exist in one place only.
- [ ] Both workflows behave as before (same triggers, same artifacts, same Pages deployment).
- [ ] PR runs of `build-catalog.yml` still skip download/build unless spec 012 is done.
- [ ] Workflow YAML is valid (`actionlint` clean if available).

## Out of scope

- Changing triggers or schedules.
- Running the build on pull requests (spec 012).

## How to verify

```sh
npm run check
actionlint .github/workflows/*.yml .github/actions/*/action.yml   # if installed
```

Then run both workflows with `workflow_dispatch` on the PR branch and confirm they pass.

## Depends on

001, 006 (preferred; avoids pinning the same actions twice).
